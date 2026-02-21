class LogsController < ApplicationController
  skip_forgery_protection

  def create
    params = JSON.parse(request.body.read)
    log_group = params.fetch("log_group")
    resource_id = params["resource_id"]
    filter_pattern = params["filter_pattern"]
    period = params["period"] || 1.hour

    records = LogIngestionService.new.ingest(
      log_group: log_group,
      resource_id: resource_id,
      filter_pattern: filter_pattern,
      period: period
    )

    render json: { synced: records.size }, status: :ok
  rescue LogIngestionService::AwsError => e
    render json: { error: e.message }, status: :service_unavailable
  end
end
