#!/usr/bin/env ruby
# Test: Ruby agents (sub-agents + orchestrator)

require_relative "config/environment"
require "langchain"

puts "=== Test 1: AnomalyAgent (direct) ==="
begin
  result = AnomalyAgent.run("Find cost anomalies in the last 7 days")
  puts "AnomalyAgent response (#{result.length} chars):"
  puts result[0..500]
  puts "✓ AnomalyAgent OK"
rescue => e
  puts "✗ AnomalyAgent FAILED: #{e.class}: #{e.message}"
  puts e.backtrace.first(3).join("\n")
end

puts "\n=== Test 2: SolutionAgent (direct) ==="
begin
  result = SolutionAgent.run("What cost optimization recommendations do you have based on current data?")
  puts "SolutionAgent response (#{result.length} chars):"
  puts result[0..500]
  puts "✓ SolutionAgent OK"
rescue => e
  puts "✗ SolutionAgent FAILED: #{e.class}: #{e.message}"
  puts e.backtrace.first(3).join("\n")
end

puts "\n=== Test 3: InvestigationAgent (direct) ==="
begin
  result = InvestigationAgent.run("Investigate recent cost changes and correlate with github commits")
  puts "InvestigationAgent response (#{result.length} chars):"
  puts result[0..500]
  puts "✓ InvestigationAgent OK"
rescue => e
  puts "✗ InvestigationAgent FAILED: #{e.class}: #{e.message}"
  puts e.backtrace.first(3).join("\n")
end

puts "\n=== Test 4: OrchestratorAgent (full pipeline) ==="
begin
  result = OrchestratorAgent.chat("Analyze cloud costs for the last week and give me a summary")
  puts "OrchestratorAgent response (#{result.length} chars):"
  puts result[0..800]
  puts "✓ OrchestratorAgent OK"
rescue => e
  puts "✗ OrchestratorAgent FAILED: #{e.class}: #{e.message}"
  puts e.backtrace.first(5).join("\n")
end

puts "\n=== Done ==="
