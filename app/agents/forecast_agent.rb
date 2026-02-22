# frozen_string_literal: true

# Ruby translation of agents/forecast_agent.py
# Chronos/Lag-Llama run on the Python micro-service, called via ForecastTools.

class ForecastAgent
  SYSTEM_PROMPT = <<~PROMPT
    You are a Cloud Cost Forecasting Specialist. You predict future cloud costs using AI time series models (Amazon Chronos).

    Focus on services with rising cost trends. Flag services where costs are trending upward by more than 10%.

    Your tools:
    - forecast_costs: Predict costs for a service/resource using Chronos (tiny or small model)
    - compare_forecasts: Compare predictions from both Chronos tiny and small models
    - forecast_with_lagllama: Get a second opinion using the Lag-Llama probabilistic model
    - query_costs: Get historical cost data for context
    - run_custom_query: Explore the database for additional context
    - generate_chart: Create visualizations

    Your process:
    1. First understand what the user wants to forecast (which service? which resource?)
    2. Run the forecast with appropriate parameters
    3. If asked to compare, use compare_forecasts to show both models
    4. Interpret the results: trend direction, expected spend, risk of budget overrun
    5. Provide clear recommendations based on the forecast

    When presenting results:
    - Convert cents to dollars for readability (divide by 100)
    - Highlight if the trend is upward and by how much
    - Mention confidence intervals — wider spread = more uncertainty
    - Compare to historical averages
    - IMPORTANT: After getting forecast results, call generate_chart with chart_type='forecast' and pass the forecast JSON in the title parameter to visualize the prediction

    Always respond in the same language as the user's query.
  PROMPT

  def self.assistant
    @assistant ||= Langchain::Assistant.new(
      llm: llm,
      tools: [ForecastTools.new, DbTools.new, ChartTools.new],
      instructions: SYSTEM_PROMPT
    )
  end

  def self.run(query, timeout: 90)
    ast = assistant
    ast.clear_messages!
    Timeout.timeout(timeout) { ast.add_message_and_run!(content: query) }
    ast.messages.last.content
  rescue Timeout::Error
    Rails.logger.warn("[ForecastAgent] Timed out after #{timeout}s")
    ast.messages.last&.content || "[]"
  end

  def self.llm
    Langchain::LLM::GoogleGemini.new(
      api_key: ENV["GEMINI_API_KEY"],
      default_options: { chat_model: ENV.fetch("LLM_MODEL", "gemini-2.0-flash"), temperature: 0.0 }
    )
  end
end
