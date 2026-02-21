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
    records = records.by_severity(params[:severity]) if params[:severity].present?
    render json: records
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

  private

  def days_ago
    (params[:days] || 7).to_i.days.ago
  end

  def severity_to_impact(severity)
    case severity&.downcase
    when "critical" then "High"
    when "warning", "high" then "Medium"
    else "Low"
    end
  end
end
