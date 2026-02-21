require "test_helper"

class CloudwatchIngestionServiceTest < ActiveSupport::TestCase
  test "ingest persists cloudwatch metric datapoints" do
    datapoints = [
      OpenStruct.new(timestamp: Time.current - 30.minutes, average: 75.5, unit: "Percent"),
      OpenStruct.new(timestamp: Time.current - 60.minutes, average: 50.0, unit: "Percent")
    ]
    mock_response = OpenStruct.new(datapoints: datapoints)

    mock_client = Object.new
    mock_client.define_singleton_method(:get_metric_statistics) { |**_| mock_response }

    svc = CloudwatchIngestionService.new(client: mock_client)
    records = svc.ingest(
      namespace: "AWS/EC2",
      metric_name: "CPUUtilization",
      resource_id: "arn:aws:ec2:us-east-1:123:instance/i-abc",
      dimensions: { "InstanceId" => "i-abc" },
      stat: "Average"
    )

    assert_equal 2, records.size
    assert records.all?(&:persisted?)
    assert_equal "AWS/EC2", records.first.namespace
    assert_equal "CPUUtilization", records.first.metric_name
  end

  test "ingest is idempotent — does not duplicate records" do
    ts = Time.current.change(usec: 0) - 30.minutes
    datapoints = [
      OpenStruct.new(timestamp: ts, average: 75.5, unit: "Percent")
    ]
    mock_response = OpenStruct.new(datapoints: datapoints)

    mock_client = Object.new
    mock_client.define_singleton_method(:get_metric_statistics) { |**_| mock_response }

    params = {
      namespace: "AWS/EC2",
      metric_name: "CPUUtilization",
      resource_id: "arn:aws:ec2:us-east-1:123:instance/i-abc",
      dimensions: { "InstanceId" => "i-abc" },
      stat: "Average"
    }

    svc = CloudwatchIngestionService.new(client: mock_client)
    svc.ingest(**params)
    svc.ingest(**params)

    assert_equal 1, CloudwatchMetric.where(
      namespace: "AWS/EC2",
      metric_name: "CPUUtilization",
      timestamp: ts
    ).count
  end

  test "ingest wraps AWS errors in AwsError" do
    mock_client = Object.new
    mock_client.define_singleton_method(:get_metric_statistics) do |**_|
      raise Aws::CloudWatch::Errors::InternalServiceFault.new(nil, "internal error")
    end

    svc = CloudwatchIngestionService.new(client: mock_client)
    assert_raises(CloudwatchIngestionService::AwsError) do
      svc.ingest(
        namespace: "AWS/EC2",
        metric_name: "CPUUtilization",
        resource_id: "i-abc",
        dimensions: { "InstanceId" => "i-abc" },
        stat: "Average"
      )
    end
  end
end
