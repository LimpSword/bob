require "test_helper"

class LogIngestionServiceTest < ActiveSupport::TestCase
  test "ingest persists log events from AWS" do
    now_ms = (Time.current.to_f * 1000).to_i
    event = OpenStruct.new(log_stream_name: "stream-1", message: "START RequestId: abc", timestamp: now_ms)
    mock_response = OpenStruct.new(events: [ event ], next_token: nil)

    mock_client = Object.new
    mock_client.define_singleton_method(:filter_log_events) { |**_| mock_response }

    svc = LogIngestionService.new(client: mock_client)
    records = svc.ingest(log_group: "/aws/lambda/foo", resource_id: "arn:aws:lambda:us-east-1:123:function:foo")

    assert_equal 1, records.size
    record = records.first
    assert record.persisted?
    assert_equal "/aws/lambda/foo", record.log_group
    assert_equal "stream-1", record.log_stream
    assert_equal "INFO", record.severity
  end

  test "ingest detects ERROR severity" do
    now_ms = (Time.current.to_f * 1000).to_i
    event = OpenStruct.new(log_stream_name: "stream-1", message: "ERROR: Something went wrong", timestamp: now_ms)
    mock_response = OpenStruct.new(events: [ event ], next_token: nil)

    mock_client = Object.new
    mock_client.define_singleton_method(:filter_log_events) { |**_| mock_response }

    svc = LogIngestionService.new(client: mock_client)
    records = svc.ingest(log_group: "/aws/lambda/foo")

    assert_equal "ERROR", records.first.severity
  end

  test "ingest handles pagination" do
    now_ms = (Time.current.to_f * 1000).to_i
    event1 = OpenStruct.new(log_stream_name: "s1", message: "msg1", timestamp: now_ms)
    event2 = OpenStruct.new(log_stream_name: "s1", message: "msg2", timestamp: now_ms + 1000)
    page1 = OpenStruct.new(events: [ event1 ], next_token: "token123")
    page2 = OpenStruct.new(events: [ event2 ], next_token: nil)

    pages = [ page1, page2 ]
    mock_client = Object.new
    mock_client.instance_variable_set(:@call_count, 0)
    mock_client.instance_variable_set(:@pages, pages)
    mock_client.define_singleton_method(:filter_log_events) do |**_|
      idx = @call_count
      @call_count += 1
      @pages[idx]
    end

    svc = LogIngestionService.new(client: mock_client)
    records = svc.ingest(log_group: "/aws/lambda/foo")

    assert_equal 2, records.size
  end

  test "ingest is idempotent — does not duplicate records" do
    now_ms = (Time.current.change(usec: 0).to_f * 1000).to_i
    event = OpenStruct.new(log_stream_name: "stream-1", message: "START RequestId: abc", timestamp: now_ms)
    mock_response = OpenStruct.new(events: [ event ], next_token: nil)

    mock_client = Object.new
    mock_client.define_singleton_method(:filter_log_events) { |**_| mock_response }

    svc = LogIngestionService.new(client: mock_client)
    svc.ingest(log_group: "/aws/lambda/foo")
    svc.ingest(log_group: "/aws/lambda/foo")

    assert_equal 1, LogEvent.where(log_group: "/aws/lambda/foo", message: "START RequestId: abc").count
  end

  test "ingest wraps AWS errors in AwsError" do
    mock_client = Object.new
    mock_client.define_singleton_method(:filter_log_events) do |**_|
      raise Aws::CloudWatchLogs::Errors::ResourceNotFoundException.new(nil, "not found")
    end

    svc = LogIngestionService.new(client: mock_client)
    assert_raises(LogIngestionService::AwsError) do
      svc.ingest(log_group: "/aws/lambda/nonexistent")
    end
  end
end
