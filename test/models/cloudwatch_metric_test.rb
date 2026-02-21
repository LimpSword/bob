require "test_helper"

class CloudwatchMetricTest < ActiveSupport::TestCase
  setup do
    @now = Time.current
    CloudwatchMetric.create!(resource_id: "arn:aws:lambda:us-east-1:123:function:foo",
      namespace: "AWS/Lambda", metric_name: "Invocations", stat: "Sum",
      value: 1500.0, unit: "Count", timestamp: @now - 30.minutes, granularity: "minute")
    CloudwatchMetric.create!(resource_id: "arn:aws:ec2:us-east-1:123:instance/i-abc",
      namespace: "AWS/EC2", metric_name: "CPUUtilization", stat: "Average",
      value: 75.5, unit: "Percent", timestamp: @now - 1.hour, granularity: "hourly")
  end

  test "by_namespace scope" do
    assert_equal 1, CloudwatchMetric.by_namespace("AWS/Lambda").count
  end

  test "by_metric scope" do
    assert_equal 1, CloudwatchMetric.by_metric("CPUUtilization").count
  end

  test "by_period scope" do
    assert_equal 2, CloudwatchMetric.by_period(@now - 2.hours, @now).count
  end
end
