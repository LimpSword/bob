class ResourceTagsController < ApplicationController
  skip_forgery_protection

  def create
    params = request.body.read.presence&.then { JSON.parse(_1) } || {}
    resource_type_filters = params["resource_type_filters"]

    records = ResourceTagSyncService.new.sync(resource_type_filters: resource_type_filters)

    render json: { synced: records.size }, status: :ok
  rescue ResourceTagSyncService::AwsError => e
    render json: { error: e.message }, status: :service_unavailable
  end
end
