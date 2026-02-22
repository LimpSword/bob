# frozen_string_literal: true

# Ruby translation of tools/slack_tools.py

class SlackTools
  extend Langchain::ToolDefinition

  SEVERITY_EMOJI = {
    "critical" => ":rotating_light:",
    "high" => ":warning:",
    "medium" => ":large_blue_circle:",
    "low" => ":white_check_mark:"
  }.freeze

  define_function :send_slack_alert,
    description: "Send an alert to the team's Slack channel. Use this when you detect a critical or high severity anomaly, or when you have an important recommendation that needs immediate attention." do
    property :title, type: "string", description: "Short alert title (e.g. 'EC2 Cost Spike Detected')", required: true
    property :message, type: "string", description: "Alert details with context (resource IDs, numbers, recommendations)", required: true
    property :severity, type: "string", description: "One of 'critical', 'high', 'medium', 'low'. Default 'high'.", required: false
  end

  def send_slack_alert(title:, message:, severity: "high", **)
    webhook_url = ENV["SLACK_WEBHOOK_URL"]
    return "Slack webhook not configured" if webhook_url.blank?

    emoji = SEVERITY_EMOJI[severity] || ":bell:"
    blocks = [
      {
        type: "header",
        text: { type: "plain_text", text: "#{emoji} #{title}" }
      },
      {
        type: "section",
        text: { type: "mrkdwn", text: message }
      },
      {
        type: "context",
        elements: [
          { type: "mrkdwn", text: "*Severity:* #{severity} | *Source:* Bill or Bob Agent" }
        ]
      }
    ]

    begin
      uri = URI.parse(webhook_url)
      http = Net::HTTP.new(uri.host, uri.port)
      http.use_ssl = true
      http.read_timeout = 10

      request = Net::HTTP::Post.new(uri.path, { "Content-Type" => "application/json" })
      request.body = { blocks: blocks }.to_json

      response = http.request(request)
      if response.code == "200"
        "Slack alert sent: #{title}"
      else
        "Slack error: #{response.code} #{response.body}"
      end
    rescue => e
      "Slack error: #{e.message}"
    end
  end
end
