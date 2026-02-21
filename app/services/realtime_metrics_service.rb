class RealtimeMetricsService
  class AwsError < StandardError; end

  def initialize(region: nil, cloudwatch_client: nil, cost_explorer_client: nil, logs_client: nil)
    @region = region || Aws.config[:region] || "us-east-1"
    @cloudwatch_client = cloudwatch_client
    @cost_explorer_client = cost_explorer_client
    @logs_client = logs_client
  end

  # Fetches recent Lambda invocations from CloudWatch for the last hour.
  # Returns an array of metric data points (not persisted).
  def lambda_invocations(function_name, period: 1.hour)
    fetch_metric(
      namespace: "AWS/Lambda",
      metric_name: "Invocations",
      dimensions: { "FunctionName" => function_name },
      stat: "Sum",
      period: period
    )
  end

  # Fetches recent EC2 CPU utilization from CloudWatch.
  def ec2_cpu_utilization(instance_id, period: 1.hour)
    fetch_metric(
      namespace: "AWS/EC2",
      metric_name: "CPUUtilization",
      dimensions: { "InstanceId" => instance_id },
      stat: "Average",
      period: period
    )
  end

  # Fetches recent cost data from Cost Explorer API.
  def recent_costs(service: nil, granularity: "HOURLY")
    time_range = granularity == "DAILY" ? 30.days : 24.hours
    start_date = (Time.current - time_range).strftime("%Y-%m-%d")
    end_date = Time.current.strftime("%Y-%m-%d")

    params = {
      time_period: { start: start_date, end: end_date },
      granularity: granularity,
      metrics: [ "UnblendedCost" ],
      group_by: [ { type: "DIMENSION", key: "SERVICE" } ]
    }

    if service
      params[:filter] = { dimensions: { key: "SERVICE", values: [ service ] } }
    end

    response = cost_explorer_client.get_cost_and_usage(**params)

    response.results_by_time.flat_map do |result|
      result.groups.map do |group|
        {
          service: group.keys.first,
          amount: group.metrics["UnblendedCost"].amount.to_f,
          unit: group.metrics["UnblendedCost"].unit,
          period_start: result.time_period.start,
          period_end: result.time_period.end
        }
      end
    end
  rescue Aws::CostExplorer::Errors::ServiceError => e
    raise AwsError, "Cost Explorer error: #{e.message}"
  end

  # Fetches recent log events from CloudWatch Logs.
  def recent_log_events(log_group, filter_pattern: nil, period: 1.hour)
    start_time = ((Time.current - period).to_f * 1000).to_i
    end_time = (Time.current.to_f * 1000).to_i

    params = {
      log_group_name: log_group,
      start_time: start_time,
      end_time: end_time,
      limit: 100
    }
    params[:filter_pattern] = filter_pattern if filter_pattern

    events = []
    next_token = nil

    loop do
      params[:next_token] = next_token if next_token
      response = logs_client.filter_log_events(**params)

      response.events.each do |event|
        events << {
          log_group: log_group,
          log_stream: event.log_stream_name,
          message: event.message,
          timestamp: Time.at(event.timestamp / 1000.0)
        }
      end

      next_token = response.next_token
      break if next_token.nil? || events.size >= 100
    end

    events
  rescue Aws::CloudWatchLogs::Errors::ServiceError => e
    raise AwsError, "CloudWatch Logs error: #{e.message}"
  end

  private

  def fetch_metric(namespace:, metric_name:, dimensions:, stat:, period:)
    end_time = Time.current
    start_time = end_time - period
    period_seconds = [ (period / 60).to_i * 60, 60 ].max

    dims = dimensions.map { |k, v| { name: k, value: v } }

    response = cloudwatch_client.get_metric_statistics(
      namespace: namespace,
      metric_name: metric_name,
      dimensions: dims,
      start_time: start_time.iso8601,
      end_time: end_time.iso8601,
      period: period_seconds,
      statistics: [ stat ]
    )

    response.datapoints.sort_by(&:timestamp).map do |dp|
      {
        timestamp: dp.timestamp,
        value: dp.send(stat.downcase.to_sym),
        unit: dp.unit
      }
    end
  rescue Aws::CloudWatch::Errors::ServiceError => e
    raise AwsError, "CloudWatch error: #{e.message}"
  end

  def cloudwatch_client
    @cloudwatch_client ||= Aws::CloudWatch::Client.new(region: @region)
  end

  def cost_explorer_client
    @cost_explorer_client ||= Aws::CostExplorer::Client.new(region: @region)
  end

  def logs_client
    @logs_client ||= Aws::CloudWatchLogs::Client.new(region: @region)
  end
end
