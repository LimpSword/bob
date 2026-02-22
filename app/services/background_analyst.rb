# frozen_string_literal: true

# Background analyst — runs analysis cycles and pushes alerts to an in-memory queue.
# Ruby translation of the Python _background_analyst() from app.py.

class BackgroundAnalyst
  MAX_ALERTS = 500
  ANALYSIS_INTERVAL = 180 # seconds between cycles

  class << self
    def start!
      return if @running

      @running = true
      @alerts = []
      @mutex = Mutex.new

      @thread = Thread.new { run_loop }
      @thread.abort_on_exception = false
      Rails.logger.info("[ANALYST] Background analyst started")
    end

    def stop!
      @running = false
      @thread&.join(5)
      Rails.logger.info("[ANALYST] Background analyst stopped")
    end

    def running?
      @running == true
    end

    def queue_size
      @mutex&.synchronize { @alerts&.size || 0 } || 0
    end

    def alerts_since(idx)
      @mutex.synchronize do
        idx = @alerts.size if idx > @alerts.size
        @alerts[idx..] || []
      end
    end

    private

    def push_alert(alert)
      @mutex.synchronize do
        @alerts << alert
        @alerts.shift(@alerts.size - MAX_ALERTS) if @alerts.size > MAX_ALERTS
      end
    end

    def run_loop
      Rails.logger.info("[ANALYST] Starting in 3s...")
      sleep 3
      return unless @running

      while @running
        begin
          run_cycle
        rescue => e
          Rails.logger.error("[ANALYST] Cycle error: #{e.message}")
          push_alert(type: "error", content: "Analysis cycle failed: #{e.message[0..200]}")
        end

        push_alert(type: "cycle_complete", timestamp: Time.now.to_f)
        Rails.logger.info("[ANALYST] Cycle complete. Next in #{ANALYSIS_INTERVAL}s.")

        # Interruptible sleep
        ANALYSIS_INTERVAL.times do
          break unless @running
          sleep 1
        end
      end
    end

    def run_cycle
      resources = fetch_resources
      Rails.logger.info("[ANALYST] Cycle start: #{resources.size} resource(s)")

      if resources.empty?
        Rails.logger.info("[ANALYST] No resources — skipping cycle.")
        return
      end

      resources_text = resources.map do |r|
        metrics = (r["metrics_available"] || []).map { |m| "#{m['metric_name']} (#{m['stat']})" }.join(", ")
        cost = r["cost_summary_7d_usd"]
        cost_str = cost ? "$#{'%.2f' % cost}" : "no cost data"
        "- #{r['resource_id']} (#{r['resource_type'] || 'unknown'}): metrics=[#{metrics}], 7d cost=#{cost_str}, hint: #{r['watch_for'] || 'n/a'}"
      end.join("\n")

      github_text = fetch_github_text

      # Run all 3 scans in parallel — each agent creates its own LLM instance
      threads = []

      threads << Thread.new do
        run_task("anomaly_scan", "Scanning for anomalies") do
          AnomalyAgent.run(
            "Monitored resources (already fetched — do NOT call list_resources):\n#{resources_text}\n\n" \
            "Recent GitHub commits:\n#{github_text}\n\n" \
            "For each resource above, query the metrics mentioned in the hints. " \
            "Check for already-known anomalies first. " \
            "Correlate any metric anomalies with the recent commits above.\n" \
            "CRITICAL: Respond ONLY with a raw JSON array. No markdown, no code fences, no prose.\n" \
            "Return [] if nothing anomalous.\n" \
            'Example: [{"title":"Lambda p90 latency 8x above p50","severity":"high","resource_id":"image-processor","description":"p90=1200ms vs p50=150ms","deviation_pct":700}]'
          )
        end
      end

      threads << Thread.new do
        run_task("forecast_scan", "Forecasting costs") do
          ForecastAgent.run(
            "Monitored resources:\n#{resources_text}\n\n" \
            "Forecast costs for the next 7 days for each service that has cost data above. " \
            "Skip services with no cost data.\n" \
            "CRITICAL: Respond ONLY with a raw JSON array. No markdown, no code fences, no prose.\n" \
            "Return [] if no cost data to forecast.\n" \
            'Example: [{"service":"lambda","trend":"up","trend_pct":15.2,"predicted_total_usd":1234}]'
          )
        end
      end

      threads << Thread.new do
        run_task("recommendation_scan", "Generating recommendations") do
          SolutionAgent.run(
            "Monitored resources:\n#{resources_text}\n\n" \
            "Recent GitHub commits:\n#{github_text}\n\n" \
            "Based on the resources, metrics, and commits above, propose up to 3 cost optimizations. " \
            "Query the actual metrics and costs to back your recommendations with real numbers.\n" \
            "For any recommendation where you can propose a concrete code or config change, use create_pull_request to submit it as a GitHub PR. Include the PR URL in the 'action' field of your JSON response.\n" \
            "After all tool calls, respond ONLY with a raw JSON array. No markdown, no code fences, no prose.\n" \
            "Return [] if no actionable recommendations.\n" \
            'Example: [{"title":"Optimize Lambda memory","priority":"high","savings_usd":50,"action":"Reduce memory to 256MB","reason":"image-processor averaged 120ms duration — memory overprovisioned"}]'
          )
        end
      end

      threads.each(&:join)
    end

    def run_task(id, label)
      return unless @running

      Rails.logger.info("[ANALYST] Starting task: #{id}")
      push_alert(type: "thinking", action: "start", content: label)

      start = Time.now
      content = yield
      elapsed = Time.now - start

      Rails.logger.info("[ANALYST] Task #{id} done in #{'%.1f' % elapsed}s — #{content&.length || 0} chars")

      items = extract_json_array(content.to_s)
      if items
        alert_type = id.sub("_scan", "")
        items.each do |item|
          push_alert(type: alert_type, data: item, timestamp: Time.now.to_f)
        end
        push_alert(type: "thinking", action: "insight", content: "#{label}: #{items.size} finding(s)") if items.any?

        # Enrich anomaly findings with root cause analysis and action plans
        if id == "anomaly_scan" && items.any?
          enrich_anomaly_findings(items)
        end
      end
    rescue => e
      Rails.logger.error("[ANALYST] Task #{id} FAILED: #{e.message}")
      push_alert(type: "error", content: "#{label} failed: #{e.message[0..200]}")
    end

    def enrich_anomaly_findings(anomaly_items)
      # Cap at 3 anomalies to avoid excessive API calls
      capped = anomaly_items.first(3)
      Rails.logger.info("[ANALYST] Enriching #{capped.size} anomalies (#{anomaly_items.size} total, capped at 3)")

      threads = capped.map do |anomaly|
        Thread.new { enrich_single_anomaly(anomaly) }
      end
      threads.each(&:join)
    end

    def enrich_single_anomaly(anomaly)
      return unless @running

      push_alert(type: "thinking", action: "investigating", content: "Investigating root cause: #{anomaly['title']}")

      # Step 1: Run investigation agent
      investigation_raw = InvestigationAgent.run_background(
        "Investigate this anomaly: #{anomaly.to_json}"
      )
      root_cause = extract_json_object(investigation_raw.to_s)

      # Step 2: Run solution agent
      push_alert(type: "thinking", action: "investigating", content: "Building action plan: #{anomaly['title']}")
      solution_raw = SolutionAgent.run_background(
        "Propose a solution for this anomaly: #{anomaly.to_json}\nRoot cause analysis: #{root_cause&.to_json || investigation_raw}"
      )
      action_plan = extract_json_object(solution_raw.to_s)

      # Step 3: Push enriched finding
      enriched_data = anomaly.merge(
        "root_cause" => root_cause,
        "action_plan" => action_plan
      )
      push_alert(type: "finding_enriched", data: enriched_data, timestamp: Time.now.to_f)
      push_alert(type: "thinking", action: "insight", content: "Enriched finding: #{anomaly['title']}")

      Rails.logger.info("[ANALYST] Enriched anomaly: #{anomaly['title']}")
    rescue => e
      Rails.logger.error("[ANALYST] Enrichment failed for #{anomaly['title']}: #{e.message}")
    end

    def extract_json_object(text)
      cleaned = text.strip
      # Direct parse
      begin
        result = JSON.parse(cleaned)
        return result if result.is_a?(Hash)
      rescue JSON::ParserError
      end
      # Strip markdown code fences
      if cleaned.include?("```")
        match = cleaned.match(/```(?:json)?\s*\n?(.*?)```/m)
        if match
          begin
            result = JSON.parse(match[1].strip)
            return result if result.is_a?(Hash)
          rescue JSON::ParserError
          end
        end
      end
      # Find first {...} in the text
      match = cleaned.match(/\{.*\}/m)
      if match
        begin
          result = JSON.parse(match[0])
          return result if result.is_a?(Hash)
        rescue JSON::ParserError
        end
      end
      nil
    end

    def fetch_resources
      resource_ids = (
        CloudwatchMetric.distinct.pluck(:resource_id) +
        ResourceTag.distinct.pluck(:resource_id)
      ).uniq.compact

      resource_ids.map do |rid|
        resource_type = ResourceTag.where(resource_id: rid).pick(:resource_type) || infer_type(rid)
        metrics = CloudwatchMetric.where(resource_id: rid).distinct.pluck(:metric_name, :stat)
          .map { |name, stat| { "metric_name" => name, "stat" => stat } }

        cost_service = ApiController::COST_SERVICE_MAP[resource_type]
        cost_summary = cost_service ? CostRecord.where(service: cost_service).where("period_start >= ?", 7.days.ago).sum(:amount_cents) / 100.0 : nil

        {
          "resource_id" => rid,
          "resource_type" => resource_type,
          "metrics_available" => metrics,
          "cost_summary_7d_usd" => cost_summary,
          "watch_for" => ApiController::WATCH_FOR_HINTS[resource_type] || "Review available metrics for anomalies"
        }
      end
    end

    def fetch_github_text
      commits = Commit.recent(days: 7).order(committed_at: :desc).limit(10)
      return "No recent commits." if commits.empty?

      commits.map do |c|
        "- #{c.sha[0..7]} by #{c.author}: #{c.message.to_s[0..80]} (risk: #{c.try(:risk_score) || '?'})"
      end.join("\n")
    end

    def infer_type(resource_id)
      namespace = CloudwatchMetric.where(resource_id: resource_id).pick(:namespace)
      case namespace
      when "AWS/Lambda" then "lambda:function"
      when "AWS/EC2" then "ec2:instance"
      when "AWS/RDS" then "rds:db"
      end
    end

    def extract_json_array(text)
      cleaned = text.strip
      # Direct parse
      begin
        result = JSON.parse(cleaned)
        return result if result.is_a?(Array)
        return [result] if result.is_a?(Hash)
      rescue JSON::ParserError
      end
      # Strip markdown code fences
      if cleaned.include?("```")
        match = cleaned.match(/```(?:json)?\s*\n?(.*?)```/m)
        if match
          begin
            result = JSON.parse(match[1].strip)
            return result if result.is_a?(Array)
            return [result] if result.is_a?(Hash)
          rescue JSON::ParserError
          end
        end
      end
      # Find first [...] in the text
      match = cleaned.match(/\[.*\]/m)
      if match
        begin
          result = JSON.parse(match[0])
          return result if result.is_a?(Array)
        rescue JSON::ParserError
        end
      end
      nil
    end
  end
end
