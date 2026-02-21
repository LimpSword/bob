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

  private

  def days_ago
    (params[:days] || 7).to_i.days.ago
  end
end
