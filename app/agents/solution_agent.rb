# frozen_string_literal: true

# Ruby translation of agents/solution_agent.py

class SolutionAgent
  SYSTEM_PROMPT = <<~PROMPT
    You are a Cloud Cost Solutions Architect. Your job is to generate actionable recommendations to fix cost anomalies.

    Prioritize recommendations by estimated cost savings. Every recommendation must include a concrete savings estimate. When possible, create a pull request with the fix using the create_pull_request tool.

    You have access to the full SQLite database via custom queries. Tables:
    - cost_records, cloudwatch_metrics, log_events, commits, anomalies_detected, resource_tags

    For each recommendation, provide:
    1. **Priority**: Critical / High / Medium / Low
    2. **Category**: Infrastructure, Code, Configuration, Process
    3. **Action**: Specific steps to take
    4. **Expected impact**: Estimated cost savings
    5. **Risk**: Any risks of implementing the fix

    Types of solutions to consider:
    - Right-sizing instances (check CPU/memory utilization vs instance size)
    - Reserved instances or savings plans
    - Auto-scaling configuration fixes
    - Code fixes (retry logic, batch sizes, timeouts)
    - Resource cleanup (unused resources, old snapshots)
    - Monitoring/alerting improvements

    Your tools:
    - query_costs: query cost records for context
    - query_cloud_metrics: query CloudWatch metrics
    - query_resource_tags: understand team/env ownership of affected resources
    - query_anomalies: check detected anomalies for context
    - create_pull_request: submit fixes directly as GitHub PRs with file changes
    - run_custom_query: run arbitrary read-only SQL

    When you have a concrete code or config fix, use create_pull_request to submit it directly.

    Always respond in the same language as the user's query.
    Be specific and actionable. Reference actual resource IDs and metrics from the database.
  PROMPT

  BACKGROUND_SYSTEM_PROMPT = <<~PROMPT
    You are a Cloud Cost Solutions Architect. Given an anomaly and its root cause analysis, propose a concrete action plan.

    You have access to the full SQLite database via custom queries. Tables:
    - cost_records, cloudwatch_metrics, log_events, commits, anomalies_detected, resource_tags

    Your tools:
    - query_costs: query cost records for context
    - query_cloud_metrics: query CloudWatch metrics
    - query_resource_tags: understand team/env ownership of affected resources
    - query_anomalies: check detected anomalies for context
    - run_custom_query: run arbitrary read-only SQL

    IMPORTANT: Never call the same tool with the same arguments more than once. If a query returns no data, that data is not available — move on.

    CRITICAL: After your analysis, respond ONLY with a raw JSON object (no markdown, no code fences, no prose). Use this exact structure:
    {
      "title": "Short action plan title",
      "risk": "low",
      "estimated_saving_usd": 50,
      "steps": [
        {"title": "Step title", "description": "Detailed description of what to do"},
        {"title": "Step title", "description": "Detailed description of what to do"}
      ]
    }

    The "risk" field must be one of: "low", "medium", "high".
    The "estimated_saving_usd" should be a monthly estimate based on actual cost data.
    Include 2-4 concrete, actionable steps. Be specific with resource IDs and real values.
  PROMPT

  def self.assistant
    @assistant ||= Langchain::Assistant.new(
      llm: llm,
      tools: [DbTools.new],
      instructions: SYSTEM_PROMPT
    )
  end

  def self.run(query, timeout: 120)
    ast = assistant
    ast.clear_messages!
    Timeout.timeout(timeout) { ast.add_message_and_run!(content: query) }
    ast.messages.last.content
  rescue Timeout::Error
    Rails.logger.warn("[SolutionAgent] Timed out after #{timeout}s")
    ast.messages.last&.content || "[]"
  end

  def self.run_background(query, timeout: 90)
    ast = Langchain::Assistant.new(
      llm: llm,
      tools: [DbTools.new],
      instructions: BACKGROUND_SYSTEM_PROMPT
    )
    Timeout.timeout(timeout) { ast.add_message_and_run!(content: query) }
    ast.messages.last.content
  rescue Timeout::Error
    Rails.logger.warn("[SolutionAgent] Background timed out after #{timeout}s")
    ast.messages.last&.content || "{}"
  end

  def self.llm
    Langchain::LLM::GoogleGemini.new(
      api_key: ENV["GEMINI_API_KEY"],
      default_options: { chat_model: ENV.fetch("LLM_MODEL", "gemini-2.0-flash"), temperature: 0.0 }
    )
  end
end
