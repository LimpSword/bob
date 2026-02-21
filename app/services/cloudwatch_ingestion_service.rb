class CloudwatchIngestionService
  class AwsError < StandardError; end

  def initialize(region: nil, client: nil)
    @region = region || Aws.config[:region] || "us-east-1"
    @client = client
  end

  def ingest(namespace:, metric_name:, resource_id:, dimensions:, stat: "Average", period: 1.hour, granularity: "minute")
    end_time = Time.current
    start_time = end_time - period
    period_seconds = [ (period / 60).to_i * 60, 60 ].max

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
