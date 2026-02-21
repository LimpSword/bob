class CostsController < ApplicationController
  skip_forgery_protection

  def create
    params = request.body.read.presence&.then { JSON.parse(_1) } || {}
    granularity = params["granularity"] || "DAILY"
    days = params["days"] || 30

    records = CostIngestionService.new.ingest(granularity: granularity, days: days)

    render json: { synced: records.size }, status: :ok
  rescue CostIngestionService::AwsError => e
    render json: { error: e.message }, status: :service_unavailable
  end
end
