require "test_helper"

class LogEventTest < ActiveSupport::TestCase
  setup do
    @now = Time.current
    @resource_id = "arn:aws:lambda:us-east-1:123:function:foo"
    LogEvent.create!(resource_id: @resource_id, log_group: "/aws/lambda/foo",
      log_stream: "2024/01/01/[$LATEST]abc", message: "Task timed out after 30 seconds",
      severity: "ERROR", ingested_at: @now, event_timestamp: @now - 10.minutes)
    LogEvent.create!(resource_id: @resource_id, log_group: "/aws/lambda/foo",
      log_stream: "2024/01/01/[$LATEST]abc", message: "START RequestId: abc",
      severity: "INFO", ingested_at: @now, event_timestamp: @now - 15.minutes)
  end

  test "errors scope" do
    assert_equal 1, LogEvent.errors.count
  end

  test "by_resource scope" do
    assert_equal 2, LogEvent.by_resource(@resource_id).count
  end

  test "by_period scope" do
    assert_equal 1, LogEvent.by_period(@now - 12.minutes, @now).count
  end
end
