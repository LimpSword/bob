require "test_helper"

class CostRecordTest < ActiveSupport::TestCase
  setup do
    @now = Time.current
    CostRecord.create!(resource_id: "arn:aws:lambda:us-east-1:123:function:foo", service: "AWSLambda",
      usage_type: "Lambda-GB-Second", amount_cents: 150, granularity: "hourly",
      period_start: @now - 1.hour, period_end: @now)
    CostRecord.create!(resource_id: "arn:aws:ec2:us-east-1:123:instance/i-abc", service: "AmazonEC2",
      usage_type: "BoxUsage:t3.micro", amount_cents: 300, granularity: "daily",
      period_start: @now - 1.day, period_end: @now)
  end

  test "by_service scope filters by service" do
    assert_equal 1, CostRecord.by_service("AWSLambda").count
  end

  test "daily and hourly scopes" do
    assert_equal 1, CostRecord.daily.count
    assert_equal 1, CostRecord.hourly.count
  end

  test "by_period scope filters by time range" do
    assert_equal 2, CostRecord.by_period(@now - 2.days, @now).count
    assert_equal 1, CostRecord.by_period(@now - 2.hours, @now - 30.minutes).count
  end

  test "currency defaults to USD" do
    record = CostRecord.create!(resource_id: "arn:test", service: "Test",
      amount_cents: 100, granularity: "daily", period_start: @now, period_end: @now + 1.day)
    assert_equal "USD", record.currency
  end
end
