# frozen_string_literal: true

# Sub-agents wrapped as tools for the orchestrator.

class OrchestratorTools
  extend Langchain::ToolDefinition

  define_function :detect_anomalies,
    description: "Detect cost and metric anomalies in cloud infrastructure." do
    property :query, type: "string", description: "What to analyze, e.g. 'Find cost anomalies in the last 7 days'.", required: true
  end

  def detect_anomalies(query:, **)
    AnomalyAgent.run(query)
  end

  define_function :investigate_anomaly,
    description: "Investigate the root cause of a cloud cost anomaly." do
    property :query, type: "string", description: "Description of the anomaly to investigate, including resource IDs and time range.", required: true
  end

  def investigate_anomaly(query:, **)
    InvestigationAgent.run(query)
  end

  define_function :propose_solutions,
    description: "Generate solutions and recommendations for cloud cost issues." do
    property :query, type: "string", description: "Description of the problem including anomaly details and root cause.", required: true
  end

  def propose_solutions(query:, **)
    SolutionAgent.run(query)
  end

  define_function :forecast_cloud_costs,
    description: "Forecast future cloud costs using AI time series models (Chronos)." do
    property :query, type: "string", description: "What to forecast, e.g. 'Predict EC2 costs for next week'.", required: true
  end

  def forecast_cloud_costs(query:, **)
    ForecastAgent.run(query)
  end
end
