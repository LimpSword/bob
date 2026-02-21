require "test_helper"

class CostIngestionServiceTest < ActiveSupport::TestCase
  test "ingest creates cost records from AWS response" do
    group = OpenStruct.new(
      keys: [ "AWSLambda", "Lambda-GB-Second" ],
      metrics: { "UnblendedCost" => OpenStruct.new(amount: "1.50", unit: "USD") }
    )
    result_by_time = OpenStruct.new(
      time_period: OpenStruct.new(start: "2026-02-20", end: "2026-02-21"),
      groups: [ group ]
    )
    mock_response = OpenStruct.new(results_by_time: [ result_by_time ])

    mock_client = Object.new
    mock_client.define_singleton_method(:get_cost_and_usage) { |**_| mock_response }

    svc = CostIngestionService.new(client: mock_client)
    records = svc.ingest(granularity: "DAILY", days: 1)

    assert_equal 1, records.size
    record = records.first
    assert_equal "AWSLambda", record.service
    assert_equal "Lambda-GB-Second", record.usage_type
    assert_equal 150, record.amount_cents
    assert_equal "daily", record.granularity
    assert record.persisted?
  end

  test "ingest is idempotent — does not duplicate records" do
    group = OpenStruct.new(
      keys: [ "AWSLambda", "Lambda-GB-Second" ],
      metrics: { "UnblendedCost" => OpenStruct.new(amount: "1.50", unit: "USD") }
    )
    result_by_time = OpenStruct.new(
      time_period: OpenStruct.new(start: "2026-02-20", end: "2026-02-21"),
      groups: [ group ]
    )
    mock_response = OpenStruct.new(results_by_time: [ result_by_time ])

    mock_client = Object.new
    mock_client.define_singleton_method(:get_cost_and_usage) { |**_| mock_response }

    svc = CostIngestionService.new(client: mock_client)
    svc.ingest(granularity: "DAILY", days: 1)
    svc.ingest(granularity: "DAILY", days: 1)

    assert_equal 1, CostRecord.where(service: "AWSLambda", usage_type: "Lambda-GB-Second").count
  end

  test "ingest wraps AWS errors in AwsError" do
    mock_client = Object.new
    mock_client.define_singleton_method(:get_cost_and_usage) do |**_|
      raise Aws::CostExplorer::Errors::LimitExceededException.new(nil, "rate limited")
    end

    svc = CostIngestionService.new(client: mock_client)
    assert_raises(CostIngestionService::AwsError) do
      svc.ingest
    end
  end
end
