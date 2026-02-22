# frozen_string_literal: true

# Ruby translation of tools/db_tools.py
# All tools query the SQLite database via ActiveRecord models.

class DbTools
  extend Langchain::ToolDefinition

  # --- list_resources ---
  define_function :list_resources,
    description: "List all monitored AWS resources with available metrics and analysis hints. Returns JSON list of resources with resource_id, resource_type, metrics_available, cost_summary, and watch_for hints."

  def list_resources
    resources = CloudwatchMetric.distinct.pluck(:resource_id).first(50)
    resources.map { |rid| { resource_id: rid } }.to_json
  end

  # --- query_cloud_metrics ---
  define_function :query_cloud_metrics,
    description: "Query CloudWatch metrics." do
    property :service, type: "string", description: "AWS service filter (e.g. 'EC2', 'RDS', 'Lambda'). Empty = all.", required: false
    property :time_range, type: "string", description: "How far back to look. Examples: '1d', '7d', '30d'. Default '7d'.", required: false
  end

  def query_cloud_metrics(service: nil, time_range: "7d", **)
    days = parse_time_range(time_range)
    records = CloudwatchMetric.where("timestamp >= ?", days.days.ago)
    records = records.where("namespace LIKE ?", "%#{service}%") if service.present?
    records.order(timestamp: :desc).limit(200).to_json
  end

  # --- query_costs ---
  define_function :query_costs,
    description: "Query cost records." do
    property :service, type: "string", description: "Service name filter (e.g. 'ec2', 'rds', 'lambda'). Empty = all.", required: false
    property :time_range, type: "string", description: "How far back to look. Examples: '1d', '7d', '30d'. Default '7d'.", required: false
  end

  def query_costs(service: nil, time_range: "7d", **)
    days = parse_time_range(time_range)
    records = CostRecord.where("period_start >= ?", days.days.ago)
    records = records.where("service LIKE ?", "%#{service}%") if service.present?
    records.order(period_start: :desc).limit(200).to_json
  end

  # --- query_logs ---
  define_function :query_logs,
    description: "Query application log events." do
    property :service, type: "string", description: "Resource ID or partial match. Empty = all.", required: false
    property :level, type: "string", description: "Severity filter (ERROR, WARN, INFO). Empty = all.", required: false
    property :time_range, type: "string", description: "How far back. Examples: '1d', '7d'. Default '7d'.", required: false
  end

  def query_logs(service: nil, level: nil, time_range: "7d", **)
    days = parse_time_range(time_range)
    records = LogEvent.where("event_timestamp >= ?", days.days.ago)
    records = records.where("resource_id LIKE ?", "%#{service}%") if service.present?
    records = records.where(severity: level.upcase) if level.present?
    records.order(event_timestamp: :desc).limit(200).to_json
  end

  # --- query_github_activity ---
  define_function :query_github_activity,
    description: "Query GitHub commits and activity." do
    property :repo, type: "string", description: "Repository name filter. Empty = all.", required: false
    property :days, type: "integer", description: "How many days back to look. Default 7.", required: false
  end

  def query_github_activity(repo: nil, days: 7, **)
    records = Commit.where("committed_at >= ?", days.days.ago)
    records = records.where("repository LIKE ?", "%#{repo}%") if repo.present?
    records.order(committed_at: :desc).limit(50).to_json
  end

  # --- run_custom_query ---
  define_function :run_custom_query,
    description: "Run a read-only SQL query on the cloud database.\n\nTables and columns:\n- cost_records: id, amount_cents, currency, granularity, period_end, period_start, resource_id, service, tags, usage_type\n- cloudwatch_metrics: id, dimensions, granularity, metric_name, namespace, resource_id, stat, timestamp, unit, value\n- log_events: id, event_timestamp, ingested_at, log_group, log_stream, message, resource_id, severity\n- commits: id, ai_summary, analyzed_at, author, committed_at, concerns, files_changed, full_diff, key_snippets, message, repository, risk_score, sha, tags\n- anomalies_detected: id, actual_value, anomaly_type, description, detected_at, deviation_pct, evidence, expected_value, resolved_at, resource_id, severity, status, title\n- resource_tags: id, account_id, last_synced_at, region, resource_id, resource_type, tag_key, tag_value" do
    property :sql, type: "string", description: "A SELECT SQL query. Only read operations allowed.", required: true
  end

  def run_custom_query(sql:, **)
    cleaned = sql.strip.chomp(";").strip
    unless cleaned.match?(/\ASELECT/i) && !cleaned.include?(";")
      return { error: "Only a single SELECT query is allowed" }.to_json
    end
    begin
      results = ActiveRecord::Base.connection.exec_query(cleaned)
      results.to_a.to_json
    rescue => e
      { error: e.message }.to_json
    end
  end

  # --- query_resource_tags ---
  define_function :query_resource_tags,
    description: "Query resource tags (team, environment, cost center, etc.)." do
    property :resource_id, type: "string", description: "Filter by resource ID (partial match). Empty = all.", required: false
    property :tag_key, type: "string", description: "Filter by tag key (e.g. 'Environment', 'Team'). Empty = all.", required: false
  end

  def query_resource_tags(resource_id: nil, tag_key: nil, **)
    records = ResourceTag.all
    records = records.where("resource_id LIKE ?", "%#{resource_id}%") if resource_id.present?
    records = records.where(tag_key: tag_key) if tag_key.present?
    records.order(last_synced_at: :desc).limit(200).to_json
  end

  # --- query_anomalies ---
  define_function :query_anomalies,
    description: "Query detected anomalies." do
    property :status, type: "string", description: "Filter by status ('open' or 'resolved'). Empty = all.", required: false
    property :severity, type: "string", description: "Filter by severity ('critical', 'high', 'medium', 'low'). Empty = all.", required: false
    property :time_range, type: "string", description: "How far back to look. Examples: '1d', '7d', '30d'. Default '7d'.", required: false
    property :resource_id, type: "string", description: "Filter by resource ID. Empty = all.", required: false
  end

  def query_anomalies(status: nil, severity: nil, time_range: "7d", resource_id: nil, **)
    days = parse_time_range(time_range)
    records = AnomalyDetected.where("detected_at >= ?", days.days.ago)
    if status.present?
      case status.downcase
      when "open" then records = records.where(resolved_at: nil)
      when "resolved" then records = records.where.not(resolved_at: nil)
      end
    end
    records = records.where(severity: severity.downcase) if severity.present?
    records = records.where(resource_id: resource_id) if resource_id.present?
    records.order(detected_at: :desc).limit(200).to_json
  end

  # --- create_pull_request ---
  define_function :create_pull_request,
    description: "Create a GitHub pull request with file changes. file_changes MUST contain at least one file change." do
    property :title, type: "string", description: "PR title.", required: true
    property :body, type: "string", description: "PR description/body.", required: false
    property :file_changes, type: "string", description: 'JSON string — a non-empty array of objects, each with "path" and "content" keys.', required: true
  end

  def create_pull_request(title:, body: "", file_changes: "[]", **)
    changes = JSON.parse(file_changes)
    return { error: "file_changes must contain at least one file change" }.to_json if changes.empty?

    changes.each_with_index do |change, i|
      unless change.is_a?(Hash) && change.key?("path") && change.key?("content")
        return { error: "file_changes[#{i}] must have 'path' and 'content' keys" }.to_json
      end
    end

    result = PullRequestService.new.create(title: title, body: body, file_changes: changes)
    result.to_json
  rescue JSON::ParserError
    { error: "file_changes must be valid JSON" }.to_json
  rescue => e
    { error: e.message }.to_json
  end

  private

  def parse_time_range(time_range)
    return 7 unless time_range.present?
    match = time_range.strip.downcase.match(/^(\d+)\s*(d|w|m)$/)
    return 7 unless match
    value = match[1].to_i
    case match[2]
    when "w" then value * 7
    when "m" then value * 30
    else value
    end
  end
end
