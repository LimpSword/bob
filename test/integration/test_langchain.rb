#!/usr/bin/env ruby
# Quick test: langchainrb + OpenAI tool calling

require "bundler/setup"
require "langchain"
require "dotenv/load"

# 1. Test basic LLM call
puts "=== Test 1: Basic LLM call ==="
llm = Langchain::LLM::OpenAI.new(
  api_key: ENV["OPENAI_API_KEY"],
  default_options: { chat_model: "gpt-4o-mini", temperature: 0.0 }
)

response = llm.chat(messages: [{ role: "user", content: "Say 'Hello from Ruby!' and nothing else." }])
puts response.chat_completion
puts

# 2. Test tool definition
puts "=== Test 2: Tool definition ==="

class CostQueryTool
  extend Langchain::ToolDefinition

  define_function :query_costs, description: "Query cloud cost records from the database" do
    property :service, type: "string", description: "Service name (e.g. ec2, lambda)", required: false
    property :days, type: "integer", description: "Number of days to look back", required: false
  end

  def query_costs(service: nil, days: 7)
    # Simulated response for testing
    "[{\"service\":\"ec2\",\"amount_cents\":45000,\"period\":\"2026-02-21\"},{\"service\":\"lambda\",\"amount_cents\":12000,\"period\":\"2026-02-21\"}]"
  end
end

tool = CostQueryTool.new
puts "Tool defined: CostQueryTool"
puts

# 3. Test assistant with tool
puts "=== Test 3: Assistant with tool calling ==="
assistant = Langchain::Assistant.new(
  llm: llm,
  tools: [tool],
  instructions: "You are a cloud cost analyst. Use the query_costs tool to answer questions about cloud spending. Be concise."
)

assistant.add_message_and_run!(content: "What are the current cloud costs?")
puts assistant.messages.last.content
