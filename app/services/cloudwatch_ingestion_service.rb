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

    response = client.get_metric_statistics(
      namespace: namespace,
      metric_name: metric_name,
      dimensions: dims,
      start_time: start_time.iso8601,
      end_time: end_time.iso8601,
      period: period_seconds,
      statistics: [ stat ]
    )

    records = []

    response.datapoints.each do |dp|
      record = CloudwatchMetric.find_or_initialize_by(
        namespace: namespace,
        metric_name: metric_name,
        resource_id: resource_id,
        stat: stat,
        timestamp: dp.timestamp,
        granularity: granularity
      )

      record.assign_attributes(
        value: dp.send(stat.downcase.to_sym),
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
