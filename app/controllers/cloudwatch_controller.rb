class CloudwatchController < ApplicationController
  skip_forgery_protection

  def create
    params = JSON.parse(request.body.read)
    namespace = params.fetch("namespace")
    metric_name = params.fetch("metric_name")
    resource_id = params.fetch("resource_id")
    dimensions = params.fetch("dimensions")
    stat = params["stat"] || "Average"
    time_range = params["time_range"] || 24.hours
    granularity = params["granularity"] || "minute"

    records = CloudwatchIngestionService.new.ingest(
      namespace: namespace,
      metric_name: metric_name,
      resource_id: resource_id,
      dimensions: dimensions,
      stat: stat,
      time_range: time_range,
      granularity: granularity
    )

    render json: { synced: records.size }, status: :ok
  rescue CloudwatchIngestionService::AwsError => e
    render json: { error: e.message }, status: :service_unavailable
  end
end
