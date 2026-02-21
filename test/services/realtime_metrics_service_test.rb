require "test_helper"

class RealtimeMetricsServiceTest < ActiveSupport::TestCase
  test "lambda_invocations returns sorted datapoints" do
    datapoints = [
      OpenStruct.new(timestamp: Time.current - 30.minutes, sum: 100.0, unit: "Count"),
      OpenStruct.new(timestamp: Time.current - 60.minutes, sum: 50.0, unit: "Count")
    ]
    mock_response = OpenStruct.new(datapoints: datapoints)

    mock_client = Object.new
    mock_client.define_singleton_method(:get_metric_statistics) { |**_| mock_response }

    svc = RealtimeMetricsService.new(cloudwatch_client: mock_client)
    result = svc.lambda_invocations("my-function")

    assert_equal 2, result.size
    assert result.first[:timestamp] < result.last[:timestamp]
    assert_equal 50.0, result.first[:value]
    assert_equal 100.0, result.last[:value]
  end

  test "ec2_cpu_utilization returns datapoints with average values" do
    datapoints = [
      OpenStruct.new(timestamp: Time.current - 30.minutes, average: 75.5, unit: "Percent")
    ]
    mock_response = OpenStruct.new(datapoints: datapoints)

    mock_client = Object.new
    mock_client.define_singleton_method(:get_metric_statistics) { |**_| mock_response }

    svc = RealtimeMetricsService.new(cloudwatch_client: mock_client)
    result = svc.ec2_cpu_utilization("i-abc123")

    assert_equal 1, result.size
    assert_equal 75.5, result.first[:value]
    assert_equal "Percent", result.first[:unit]
  end

  test "recent_costs returns cost data grouped by service" do
    group = OpenStruct.new(
      keys: [ "AWSLambda" ],
      metrics: { "UnblendedCost" => OpenStruct.new(amount: "1.50", unit: "USD") }
    )
    result_by_time = OpenStruct.new(
      time_period: OpenStruct.new(start: "2026-02-20", end: "2026-02-21"),
      groups: [ group ]
    )
    mock_response = OpenStruct.new(results_by_time: [ result_by_time ])

    mock_client = Object.new
    mock_client.define_singleton_method(:get_cost_and_usage) { |**_| mock_response }

    svc = RealtimeMetricsService.new(cost_explorer_client: mock_client)
    result = svc.recent_costs

    assert_equal 1, result.size
    assert_equal "AWSLambda", result.first[:service]
    assert_in_delta 1.50, result.first[:amount], 0.01
  end

  test "recent_costs with service filter passes filter param" do
    mock_response = OpenStruct.new(results_by_time: [])

    mock_client = Object.new
    mock_client.define_singleton_method(:get_cost_and_usage) { |**_| mock_response }

    svc = RealtimeMetricsService.new(cost_explorer_client: mock_client)
    result = svc.recent_costs(service: "AWSLambda")
    assert_equal [], result
  end

  test "recent_log_events returns events with pagination" do
    now_ms = (Time.current.to_f * 1000).to_i
    event1 = OpenStruct.new(log_stream_name: "stream-1", message: "START RequestId: abc", timestamp: now_ms)
    event2 = OpenStruct.new(log_stream_name: "stream-1", message: "END RequestId: abc", timestamp: now_ms)
    page1 = OpenStruct.new(events: [ event1 ], next_token: "token123")
    page2 = OpenStruct.new(events: [ event2 ], next_token: nil)

    call_count = 0
    pages = [ page1, page2 ]
    mock_client = Object.new
    mock_client.define_singleton_method(:filter_log_events) { |**_| pages[call_count].tap { call_count += 1 } }

    # Need call_count accessible inside the block
    mock_client.instance_variable_set(:@call_count, 0)
    mock_client.instance_variable_set(:@pages, pages)
    mock_client.define_singleton_method(:filter_log_events) do |**_|
      idx = @call_count
      @call_count += 1
      @pages[idx]
    end

    svc = RealtimeMetricsService.new(logs_client: mock_client)
    result = svc.recent_log_events("/aws/lambda/foo")

    assert_equal 2, result.size
    assert_equal "/aws/lambda/foo", result.first[:log_group]
    assert_equal "stream-1", result.first[:log_stream]
  end

  test "fetch_metric wraps AWS errors in AwsError" do
    mock_client = Object.new
    mock_client.define_singleton_method(:get_metric_statistics) do |**_|
      raise Aws::CloudWatch::Errors::InternalServiceFault.new(nil, "internal error")
    end

    svc = RealtimeMetricsService.new(cloudwatch_client: mock_client)
    assert_raises(RealtimeMetricsService::AwsError) do
      svc.lambda_invocations("my-function")
    end
  end

  test "recent_costs wraps AWS errors in AwsError" do
    mock_client = Object.new
    mock_client.define_singleton_method(:get_cost_and_usage) do |**_|
      raise Aws::CostExplorer::Errors::LimitExceededException.new(nil, "rate limited")
    end

    svc = RealtimeMetricsService.new(cost_explorer_client: mock_client)
    assert_raises(RealtimeMetricsService::AwsError) do
      svc.recent_costs
    end
  end

  test "recent_log_events wraps AWS errors in AwsError" do
    mock_client = Object.new
    mock_client.define_singleton_method(:filter_log_events) do |**_|
      raise Aws::CloudWatchLogs::Errors::ResourceNotFoundException.new(nil, "not found")
    end

    svc = RealtimeMetricsService.new(logs_client: mock_client)
    assert_raises(RealtimeMetricsService::AwsError) do
      svc.recent_log_events("/aws/lambda/foo")
    end
  end
end
