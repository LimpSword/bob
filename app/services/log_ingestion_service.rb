class LogIngestionService
  class AwsError < StandardError; end

  def initialize(region: nil, client: nil)
    @region = region || Aws.config[:region] || "us-east-1"
    @client = client
  end

  def ingest(log_group:, resource_id: nil, filter_pattern: nil, time_range: 24.hours)
    start_time = ((Time.current - time_range).to_f * 1000).to_i
    end_time = (Time.current.to_f * 1000).to_i

    params = {
      log_group_name: log_group,
      start_time: start_time,
      end_time: end_time
    }
    params[:filter_pattern] = filter_pattern if filter_pattern

    records = []
    next_token = nil

    loop do
      params[:next_token] = next_token if next_token
      response = client.filter_log_events(**params)

      response.events.each do |event|
        event_ts = Time.at(event.timestamp / 1000.0)

        record = LogEvent.find_or_initialize_by(
          log_group: log_group,
          log_stream: event.log_stream_name,
          event_timestamp: event_ts,
          message: event.message
        )

        record.assign_attributes(
          resource_id: resource_id,
          severity: detect_severity(event.message),
          ingested_at: Time.current
        )

        record.save!
        records << record
      end

      next_token = response.next_token
      break if next_token.nil?
    end

    records
  rescue Aws::CloudWatchLogs::Errors::ServiceError => e
    raise AwsError, "CloudWatch Logs error: #{e.message}"
  end

  private

  def detect_severity(message)
    case message
    when /\bERROR\b/i, /\bFATAL\b/i, /Task timed out/i
      "ERROR"
    when /\bWARN\b/i
      "WARN"
    else
      "INFO"
    end
  end

  def client
    @client ||= Aws::CloudWatchLogs::Client.new(region: @region)
  end
end
