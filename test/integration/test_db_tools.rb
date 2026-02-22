#!/usr/bin/env ruby
# Test: DbTools with langchainrb assistant

require_relative "config/environment"
require "langchain"

puts "=== Test DbTools ==="

llm = Langchain::LLM::OpenAI.new(
  api_key: ENV["OPENAI_API_KEY"],
  default_options: { chat_model: "gpt-4o-mini", temperature: 0.0 }
)

tool = DbTools.new

# Test 1: Direct method call
puts "\n--- Test 1: Direct query_costs call ---"
result = tool.query_costs(service: "ec2", time_range: "7d")
puts "Result length: #{result.length} chars"
parsed = JSON.parse(result)
puts "Records: #{parsed.length}"
puts "First record: #{parsed.first}" if parsed.any?

# Test 2: Direct query_anomalies call
puts "\n--- Test 2: Direct query_anomalies call ---"
result = tool.query_anomalies(status: "open")
puts "Result: #{result[0..200]}"

# Test 3: Direct run_custom_query call
puts "\n--- Test 3: Direct run_custom_query call ---"
result = tool.run_custom_query(sql: "SELECT service, SUM(amount_cents) as total FROM cost_records GROUP BY service ORDER BY total DESC")
puts "Result: #{result[0..300]}"

# Test 4: LLM with tool calling
puts "\n--- Test 4: LLM assistant with DbTools ---"
assistant = Langchain::Assistant.new(
  llm: llm,
  tools: [tool],
  instructions: "You are a cloud cost analyst. Use the tools to answer questions. Be concise."
)

assistant.add_message_and_run!(content: "What anomalies are currently open?")
puts "Agent response: #{assistant.messages.last.content}"
