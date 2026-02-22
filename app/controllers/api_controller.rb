class ApiController < ApplicationController
  skip_forgery_protection

  # GET /api/costs?service=ec2&days=7
  def costs
    records = CostRecord.where("period_start >= ?", days_ago)
    records = records.by_service(params[:service]) if params[:service].present?
    render json: records.order(period_start: :desc).limit(200)
  end

  # GET /api/metrics?namespace=EC2&metric_name=CPUUtilization&days=7&resource_id=xxx&exclude_resource=all
  def metrics
    records = CloudwatchMetric.where("timestamp >= ?", days_ago)
    records = records.by_namespace("AWS/#{params[:namespace]}") if params[:namespace].present?
    records = records.by_metric(params[:metric_name]) if params[:metric_name].present?
    records = records.where(resource_id: params[:resource_id]) if params[:resource_id].present?
    records = records.where.not(resource_id: params[:exclude_resource]) if params[:exclude_resource].present?
    render json: records.order(timestamp: :desc).limit(200)
  end

  # GET /api/logs?resource_id=xxx&severity=ERROR&days=7
  def logs
    records = LogEvent.where("event_timestamp >= ?", days_ago)
    records = records.by_resource(params[:resource_id]) if params[:resource_id].present?
    records = records.where(severity: params[:severity].upcase) if params[:severity].present?
    render json: records.order(event_timestamp: :desc).limit(200)
  end

  # GET /api/logs/recent?since=<ISO8601 timestamp>
  def logs_recent
    since = params[:since].present? ? Time.parse(params[:since]) : 1.minute.ago
    records = LogEvent.where("event_timestamp > ?", since).order(event_timestamp: :desc).limit(50)
    anomalies = AnomalyDetected.where("detected_at > ?", since).order(detected_at: :desc).limit(20)

    render json: {
      logs: records,
      anomalies: anomalies,
      server_time: Time.current.iso8601
    }
  end

  # GET /api/commits?repo=xxx&days=7
  def commits
    records = Commit.recent(days: (params[:days] || 7).to_i)
    records = records.by_repo(params[:repo]) if params[:repo].present?
    render json: records.order(committed_at: :desc).limit(50).map(&:compact_view)
  end

  # GET /api/resource_tags?resource_id=xxx&tag_key=Environment
  def resource_tags
    records = ResourceTag.all
    records = records.for_resource(params[:resource_id]) if params[:resource_id].present?
    records = records.by_tag(params[:tag_key], params[:tag_value]) if params[:tag_key].present?
    render json: records.limit(200)
  end

  # GET /api/anomalies?status=open&severity=critical
  def anomalies
    records = AnomalyDetected.recent
    records = records.open if params[:status] == "open"
    records = records.resolved if params[:status] == "resolved"
    records = records.by_severity(params[:severity]) if params[:severity].present?
    render json: records
  end

  # PATCH /api/anomalies/:id/resolve
  def resolve_anomaly
    anomaly = AnomalyDetected.find_by(id: params[:id])
    return render(json: { error: "Not found" }, status: :not_found) unless anomaly

    anomaly.update!(status: "resolved", resolved_at: Time.current)
    render json: anomaly
  end

  # DELETE /api/anomalies/resolved
  def clear_resolved
    count = AnomalyDetected.resolved.delete_all
    render json: { deleted: count }
  end

  # GET /api/resources
  COST_SERVICE_MAP = {
    "lambda:function" => "AWS Lambda",
    "ec2:instance" => "Amazon Elastic Compute Cloud",
    "rds:db" => "Amazon RDS"
  }.freeze

  WATCH_FOR_HINTS = {
    "lambda:function" => "Compare Duration p50 vs p90 for latency divergence; check Errors Sum for error rate spikes",
    "ec2:instance" => "Check CPUUtilization average and peak; monitor NetworkIn/NetworkOut for traffic anomalies",
    "rds:db" => "Check DatabaseConnections and CPUUtilization; monitor FreeStorageSpace trend"
  }.freeze

  def resources
    resource_ids = (
      CloudwatchMetric.distinct.pluck(:resource_id) +
      ResourceTag.distinct.pluck(:resource_id)
    ).uniq.compact

    result = resource_ids.map do |rid|
      resource_type = ResourceTag.where(resource_id: rid).pick(:resource_type) || infer_resource_type(rid)

      metrics_available = CloudwatchMetric.where(resource_id: rid)
        .distinct
        .pluck(:metric_name, :stat)
        .map { |name, stat| { metric_name: name, stat: stat } }

      cost_service = COST_SERVICE_MAP[resource_type]
      cost_summary = if cost_service
        CostRecord.where(service: cost_service)
          .where("period_start >= ?", 7.days.ago)
          .sum(:amount_cents) / 100.0
      end

      {
        resource_id: rid,
        resource_type: resource_type,
        metrics_available: metrics_available,
        cost_summary_7d_usd: cost_summary,
        watch_for: WATCH_FOR_HINTS[resource_type] || "Review available metrics for anomalies"
      }
    end

    render json: result
  end

  # GET /api/dashboard_summary?days=7
  def dashboard_summary
    daily_spend = CostRecord.where("period_start >= ?", days_ago)
      .group("date(period_start)")
      .sum(:amount_cents)
      .map { |date, cents| { date: date.to_s, amount: cents / 100.0 } }
      .sort_by { |r| r[:date] }

    service_spend = CostRecord.where("period_start >= ?", days_ago)
      .group(:service)
      .sum(:amount_cents)
      .map { |service, cents| { name: service, value: cents / 100.0 } }
      .sort_by { |r| -r[:value] }

    open_anomalies = AnomalyDetected.open.order(detected_at: :desc).limit(20)

    recommendations = open_anomalies.select { |a| a.description.present? }.map do |a|
      {
        id: a.id.to_s,
        title: a.title || a.anomaly_type,
        description: a.description,
        impact: severity_to_impact(a.severity),
        savings: ((a.actual_value.to_f - a.expected_value.to_f).abs * 30).round(0),
        service: a.resource_id.to_s.split("/").first || "Unknown"
      }
    end

    render json: {
      daily_spend: daily_spend,
      service_spend: service_spend,
      recommendations: recommendations,
      anomalies: open_anomalies
    }
  end

  # GET /api/metrics_summary?days=1
  def metrics_summary
    since = (params[:days] || 1).to_i.days.ago
    metrics = CloudwatchMetric.where("timestamp >= ?", since)

    groups = {}
    metrics.find_each do |m|
      key = m.metric_name
      groups[key] ||= { metric_name: m.metric_name, namespace: m.namespace, data_points: [], values: [] }
      hour = m.timestamp.strftime("%H:00")
      groups[key][:data_points] << { time: hour, value: m.value.to_f.round(1) }
      groups[key][:values] << m.value.to_f
    end

    summary = groups.map do |key, group|
      values = group[:values]
      data = group[:data_points].sort_by { |d| d[:time] }.last(24)
      current = data.last&.dig(:value) || 0

      {
        metric_name: group[:metric_name],
        namespace: group[:namespace],
        current: current,
        peak: values.max&.round(1) || 0,
        avg: values.empty? ? 0 : (values.sum / values.size).round(1),
        min: values.min&.round(1) || 0,
        data: data
      }
    end

    render json: summary
  end

  # GET /api/lambda_metrics?days=1
  def lambda_metrics
    since = (params[:days] || 1).to_i.days.ago
    metrics = CloudwatchMetric.where("timestamp >= ?", since)
                              .where(namespace: "AWS/Lambda")

    groups = {}
    metrics.find_each do |m|
      key = "#{m.metric_name}__#{m.stat}"
      groups[key] ||= { metric_name: m.metric_name, stat: m.stat, data_points: [], values: [] }
      hour = m.timestamp.strftime("%H:00")
      groups[key][:data_points] << { time: hour, value: m.value.to_f.round(2) }
      groups[key][:values] << m.value.to_f
    end

    summary = groups.map do |_key, group|
      values = group[:values]
      data = group[:data_points].sort_by { |d| d[:time] }.last(24)
      current = data.last&.dig(:value) || 0

      {
        metric_name: group[:metric_name],
        stat: group[:stat],
        current: current,
        peak: values.max&.round(2) || 0,
        avg: values.empty? ? 0 : (values.sum / values.size).round(2),
        min: values.min&.round(2) || 0,
        data: data
      }
    end

    render json: summary
  end

  # GET /api/filters
  def filters
    teams = ResourceTag.where(tag_key: 'Team').distinct.pluck(:tag_value).compact.sort
    service_types = (
      CloudwatchMetric.distinct.pluck(:resource_id) +
      ResourceTag.distinct.pluck(:resource_id)
    ).uniq.compact.filter_map { |rid|
      rt = ResourceTag.where(resource_id: rid).pick(:resource_type) || infer_resource_type(rid)
      case rt
      when "lambda:function" then "Lambda"
      when "ec2:instance" then "EC2"
      when "rds:db" then "RDS"
      when "s3:bucket" then "S3"
      end
    }.uniq.sort

    render json: { teams: teams, services: service_types }
  end

  private

  def days_ago
    (params[:days] || 7).to_i.days.ago
  end

  def infer_resource_type(resource_id)
    namespace = CloudwatchMetric.where(resource_id: resource_id).pick(:namespace)
    case namespace
    when "AWS/Lambda" then "lambda:function"
    when "AWS/EC2" then "ec2:instance"
    when "AWS/RDS" then "rds:db"
    end
  end

  def severity_to_impact(severity)
    case severity&.downcase
    when "critical" then "High"
    when "warning", "high" then "Medium"
    else "Low"
    end
  end
end
