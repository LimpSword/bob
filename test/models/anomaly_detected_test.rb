require "test_helper"

class AnomalyDetectedTest < ActiveSupport::TestCase
  setup do
    @now = Time.current
    AnomalyDetected.create!(resource_id: "arn:aws:lambda:us-east-1:123:function:foo",
      anomaly_type: "cost_spike", severity: "high", status: "open",
      title: "Lambda cost spike detected", description: "Cost increased 300%",
      detected_at: @now - 1.hour, expected_value: 1.5, actual_value: 6.0, deviation_pct: 300.0)
    AnomalyDetected.create!(resource_id: "arn:aws:ec2:us-east-1:123:instance/i-abc",
      anomaly_type: "metric_deviation", severity: "low", status: "resolved",
      title: "EC2 CPU normal", description: "Resolved",
      detected_at: @now - 2.days, resolved_at: @now - 1.day,
      expected_value: 30.0, actual_value: 35.0, deviation_pct: 16.7)
  end

  test "open scope" do
    assert_equal 1, AnomalyDetected.open.count
  end

  test "by_severity scope" do
    assert_equal 1, AnomalyDetected.by_severity("high").count
  end

  test "recent scope returns ordered by detected_at desc" do
    results = AnomalyDetected.recent
    assert_equal 2, results.count
    assert results.first.detected_at > results.last.detected_at
  end
end
