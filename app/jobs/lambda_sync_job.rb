class LambdaSyncJob < ApplicationJob
  queue_as :default

  FUNCTION_NAME = "image-processor"
  LOG_GROUP = "/aws/lambda/#{FUNCTION_NAME}"

  METRICS = [
    { metric_name: "Duration",    stats: %w[p50 p90 Average] },
    { metric_name: "Invocations", stats: %w[Sum] },
    { metric_name: "Errors",      stats: %w[Sum] }
  ].freeze

  def perform
    region = ENV.fetch("AWS_REGION", "eu-west-3")

    sync_metrics(region)
    sync_logs(region)
    sync_costs(region)
    sync_resource_tags(region)
  end

  private

  def sync_metrics(region)
    cw = CloudwatchIngestionService.new(region: region)

    METRICS.each do |metric|
      metric[:stats].each do |stat|
        cw.ingest(
          namespace: "AWS/Lambda",
          metric_name: metric[:metric_name],
          resource_id: FUNCTION_NAME,
          dimensions: { "FunctionName" => FUNCTION_NAME },
          stat: stat,
          time_range: 1.hour,
          granularity: "five_minutes"
        )
      end
    end
  end

  def sync_logs(region)
    LogIngestionService.new(region: region).ingest(
      log_group: LOG_GROUP,
      resource_id: FUNCTION_NAME,
      time_range: 1.hour
    )
  end

  def sync_costs(region)
    CostIngestionService.new(region: region).ingest(granularity: "DAILY", days: 7)
  rescue CostIngestionService::AwsError => e
    Rails.logger.error("[LambdaSyncJob] Cost sync failed: #{e.message}")
  end

  def sync_resource_tags(region)
    ResourceTagSyncService.new(region: region).sync
  rescue ResourceTagSyncService::AwsError => e
    Rails.logger.error("[LambdaSyncJob] Tag sync failed: #{e.message}")
  end
end
