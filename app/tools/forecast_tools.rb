# frozen_string_literal: true

# Forecast tools — calls the Python micro-service (FastAPI) for Chronos/Lag-Llama.

class ForecastTools
  extend Langchain::ToolDefinition

  PYTHON_URL = ENV.fetch("PYTHON_AGENT_URL", "http://localhost:8000")

  define_function :forecast_costs,
    description: "Forecast future cloud costs using the Chronos time series model." do
    property :service, type: "string", description: "Service to forecast (e.g. 'ec2', 'lambda'). Empty = all.", required: false
    property :resource_id, type: "string", description: "Specific resource ID. Empty = all.", required: false
    property :days_history, type: "integer", description: "Days of historical data to use (default 14).", required: false
    property :days_ahead, type: "integer", description: "Days to forecast (default 7).", required: false
    property :model_size, type: "string", description: "Chronos model size — 'tiny' (fast) or 'small' (more accurate).", required: false
  end

  def forecast_costs(service: "", resource_id: "", days_history: 14, days_ahead: 7, model_size: "tiny", **)
    call_python("/forecast/costs", {
      service: service, resource_id: resource_id,
      days_history: days_history, days_ahead: days_ahead, model_size: model_size
    })
  end

  define_function :compare_forecasts,
    description: "Compare cost forecasts between Chronos tiny and small models." do
    property :service, type: "string", description: "Service to forecast. Empty = all.", required: false
    property :days_history, type: "integer", description: "Days of historical data.", required: false
    property :days_ahead, type: "integer", description: "Days to forecast ahead.", required: false
  end

  def compare_forecasts(service: "", days_history: 14, days_ahead: 7, **)
    call_python("/forecast/compare", {
      service: service, days_history: days_history, days_ahead: days_ahead
    })
  end

  define_function :forecast_with_lagllama,
    description: "Forecast using the Lag-Llama probabilistic model. Great for getting a second opinion alongside Chronos." do
    property :history_values, type: "string", description: "Comma-separated historical values (e.g. '10,12,15...')", required: true
    property :horizon, type: "integer", description: "Days to predict (default 7).", required: false
  end

  def forecast_with_lagllama(history_values:, horizon: 7, **)
    call_python("/forecast/lagllama", { history_values: history_values, horizon: horizon })
  end

  private

  def call_python(path, params)
    uri = URI.parse("#{PYTHON_URL}#{path}")
    http = Net::HTTP.new(uri.host, uri.port)
    http.read_timeout = 120  # forecasting can be slow

    request = Net::HTTP::Post.new(uri.path, { "Content-Type" => "application/json" })
    request.body = params.to_json

    response = http.request(request)
    response.body
  rescue => e
    { error: "Python forecast service unavailable: #{e.message}" }.to_json
  end
end
