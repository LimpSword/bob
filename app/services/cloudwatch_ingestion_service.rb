class CloudwatchIngestionService
  class AwsError < StandardError; end

  def initialize(region: nil, client: nil)
    @region = region || Aws.config[:region] || "us-east-1"
    @client = client
  end

  GRANULARITY_SECONDS = {
    "minute" => 60,
    "five_minutes" => 300,
    "hour" => 3600,
    "day" => 86400
  }.freeze

  def ingest(namespace:, metric_name:, resource_id:, dimensions:, stat: "Average", time_range: 24.hours, granularity: "minute")
    end_time = Time.current
    start_time = end_time - time_range
    period_seconds = GRANULARITY_SECONDS.fetch(granularity, 60)

    dims = dimensions.map { |k, v| { name: k, value: v } }

    is_percentile = stat.start_with?("p")

    metric_params = {
      namespace: namespace,
      metric_name: metric_name,
      dimensions: dims,
      start_time: start_time.iso8601,
      end_time: end_time.iso8601,
      period: period_seconds
    }

    if is_percentile
      metric_params[:extended_statistics] = [ stat ]
    else
      metric_params[:statistics] = [ stat ]
    end

    response = client.get_metric_statistics(**metric_params)

    records = []

    response.datapoints.each do |dp|
      # Key on (namespace, metric_name, timestamp, granularity, stat) — no resource_id
      # so aggregate and per-resource syncs don't create duplicates.
      record = CloudwatchMetric.find_or_initialize_by(
        namespace: namespace,
        metric_name: metric_name,
        stat: stat,
        timestamp: dp.timestamp,
        granularity: granularity
      )

      # Prefer the more specific resource_id (skip aggregate if specific exists)
      if record.persisted? && record.resource_id != "all" && resource_id == "all"
        records << record
        next
      end

      value = if is_percentile
        dp.extended_statistics[stat]
      else
        dp.send(stat.downcase.to_sym)
      end

      record.assign_attributes(
        resource_id: resource_id,
        value: value,
        unit: dp.unit,
        dimensions: dimensions
      )

      record.save!
      records << record
    end

    records
  rescue Aws::CloudWatch::Errors::ServiceError => e
    raise AwsError, "CloudWatch error: #{e.message}"
  end

  private

  def client
    @client ||= Aws::CloudWatch::Client.new(region: @region)
  end
end
