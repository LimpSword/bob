class CostIngestionService
  class AwsError < StandardError; end

  def initialize(region: nil, client: nil)
    @region = region || Aws.config[:region] || "us-east-1"
    @client = client
  end

  def ingest(granularity: "DAILY", days: 30)
    start_date = (Time.current - days.days).strftime("%Y-%m-%d")
    end_date = Time.current.strftime("%Y-%m-%d")

    response = client.get_cost_and_usage(
      time_period: { start: start_date, end: end_date },
      granularity: granularity,
      metrics: [ "UnblendedCost" ],
      group_by: [
        { type: "DIMENSION", key: "SERVICE" },
        { type: "DIMENSION", key: "USAGE_TYPE" }
      ]
    )

    records = []

    response.results_by_time.each do |result|
      period_start = Time.parse(result.time_period.start)
      period_end = Time.parse(result.time_period.end)

      result.groups.each do |group|
        service_name = group.keys[0]
        usage_type = group.keys[1]
        amount = group.metrics["UnblendedCost"].amount.to_f
        amount_cents = (amount * 100).round

        record = CostRecord.find_or_initialize_by(
          service: service_name,
          usage_type: usage_type,
          granularity: granularity.downcase,
          period_start: period_start,
          period_end: period_end
        )

        record.assign_attributes(
          amount_cents: amount_cents,
          currency: group.metrics["UnblendedCost"].unit
        )

        record.save!
        records << record
      end
    end

    records
  rescue Aws::CostExplorer::Errors::ServiceError => e
    raise AwsError, "Cost Explorer error: #{e.message}"
  end

  private

  def client
    @client ||= Aws::CostExplorer::Client.new(region: @region)
  end
end
