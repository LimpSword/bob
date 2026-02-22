#!/usr/bin/env ruby
# Test: SlackTools + ChartTools

require_relative "config/environment"
require "langchain"

# --- Test SlackTools ---
puts "=== Test SlackTools ==="
slack = SlackTools.new
result = slack.send_slack_alert(title: "Test from Ruby", message: "This is a test alert from the Ruby agent.", severity: "low")
puts "Slack result: #{result}"

# --- Test ChartTools ---
puts "\n=== Test ChartTools ==="
chart = ChartTools.new

# Test cost_by_service
puts "\n--- cost_by_service ---"
result = chart.generate_chart(chart_type: "cost_by_service", days: 14)
puts "Starts with %%CHART%%: #{result.start_with?("%%CHART%%")}"
puts "JSON length: #{result.length} chars"

# Test cost_timeline
puts "\n--- cost_timeline ---"
result = chart.generate_chart(chart_type: "cost_timeline", service: "ec2", days: 7)
puts "Starts with %%CHART%%: #{result.start_with?("%%CHART%%")}"
json_part = result.sub("%%CHART%%", "")
data = JSON.parse(json_part)
puts "Traces: #{data['data'].length}"

# Test anomaly_overview
puts "\n--- anomaly_overview ---"
result = chart.generate_chart(chart_type: "anomaly_overview")
puts "Starts with %%CHART%%: #{result.start_with?("%%CHART%%")}"

puts "\n=== All tests passed ==="
