# frozen_string_literal: true

# Ruby translation of tools/chart_tools.py
# Generates Plotly JSON for the frontend to render (no server-side Plotly needed).

class ChartTools
  extend Langchain::ToolDefinition

  define_function :generate_chart,
    description: "Generate an interactive Plotly chart from cloud data." do
    property :chart_type, type: "string",
      description: "Type of chart: 'cost_timeline', 'cost_by_service', 'metrics_timeline', 'anomaly_overview', 'forecast'",
      required: true
    property :service, type: "string", description: "Filter by service name (e.g. 'ec2', 'lambda'). Empty = all.", required: false
    property :resource_id, type: "string", description: "Filter by resource ID. Empty = all.", required: false
    property :days, type: "integer", description: "Number of days of data to show. Default 14.", required: false
    property :title, type: "string", description: "Chart title. For 'forecast' type, pass the forecast JSON data here.", required: false
  end

  def generate_chart(chart_type:, service: nil, resource_id: nil, days: 14, title: nil, **)
    case chart_type
    when "cost_timeline" then cost_timeline(service, resource_id, days, title)
    when "cost_by_service" then cost_by_service(days, title)
    when "metrics_timeline" then metrics_timeline(service, resource_id, days, title)
    when "anomaly_overview" then anomaly_overview(title)
    when "forecast" then forecast_chart(title)
    else
      { error: "Unknown chart type: #{chart_type}" }.to_json
    end
  end

  private

  def plotly_json(data:, layout:)
    "%%CHART%%" + { data: data, layout: layout }.to_json
  end

  def dark_layout(title:, xaxis_title:, yaxis_title:)
    {
      title: title,
      xaxis: { title: xaxis_title },
      yaxis: { title: yaxis_title },
      template: "plotly_dark",
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)"
    }
  end

  def cost_timeline(service, resource_id, days, title)
    records = CostRecord.where("period_start >= ?", days.days.ago)
    records = records.where("service LIKE ?", "%#{service}%") if service.present?
    records = records.where(resource_id: resource_id) if resource_id.present?

    rows = records
      .group("date(period_start)", :service)
      .sum(:amount_cents)

    # rows is { ["2026-02-21", "ec2"] => 45000, ... }
    services = rows.keys.map(&:last).uniq.sort
    traces = services.map do |svc|
      svc_data = rows.select { |(_, s), _| s == svc }.sort_by { |(d, _), _| d }
      {
        x: svc_data.map { |(d, _), _| d },
        y: svc_data.map { |(_, _), v| v / 100.0 },
        name: svc,
        mode: "lines+markers",
        type: "scatter"
      }
    end

    plotly_json(
      data: traces,
      layout: dark_layout(title: title || "Daily Costs Over Time", xaxis_title: "Date", yaxis_title: "Cost (USD)")
    )
  end

  def cost_by_service(days, title)
    rows = CostRecord.where("period_start >= ?", days.days.ago)
      .group(:service)
      .sum(:amount_cents)
      .sort_by { |_, v| -v }

    colors = ["#3b82f6", "#ef4444", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"]

    plotly_json(
      data: [{
        x: rows.map(&:first),
        y: rows.map { |_, v| v / 100.0 },
        marker: { color: colors.first(rows.size) },
        type: "bar"
      }],
      layout: dark_layout(title: title || "Cost by Service (last #{days} days)", xaxis_title: "Service", yaxis_title: "Total Cost (USD)")
    )
  end

  def metrics_timeline(service, resource_id, days, title)
    records = CloudwatchMetric.where("timestamp >= ?", days.days.ago)
    records = records.where("namespace LIKE ?", "%#{service}%") if service.present?
    records = records.where(resource_id: resource_id) if resource_id.present?
    records = records.order(:timestamp)

    metrics = records.distinct.pluck(:metric_name).sort
    traces = metrics.map do |m|
      m_data = records.where(metric_name: m)
      unit = m_data.first&.unit || ""
      {
        x: m_data.pluck(:timestamp).map(&:to_s),
        y: m_data.pluck(:value).map(&:to_f),
        name: "#{m} (#{unit})",
        mode: "lines",
        type: "scatter"
      }
    end

    plotly_json(
      data: traces,
      layout: dark_layout(title: title || "CloudWatch Metrics", xaxis_title: "Time", yaxis_title: "Value")
    )
  end

  def anomaly_overview(title)
    rows = AnomalyDetected.order(detected_at: :desc).limit(20)
    severity_colors = { "critical" => "#ef4444", "high" => "#f59e0b", "medium" => "#3b82f6", "low" => "#10b981" }

    plotly_json(
      data: [{
        x: rows.map { |r| (r.title || "")[0..40] },
        y: rows.map(&:deviation_pct),
        marker: { color: rows.map { |r| severity_colors[r.severity] || "#94a3b8" } },
        text: rows.map { |r| "#{r.severity} (#{r.status})" },
        type: "bar"
      }],
      layout: dark_layout(title: title || "Detected Anomalies — Deviation %", xaxis_title: "Anomaly", yaxis_title: "Deviation (%)")
    )
  end

  def forecast_chart(forecast_json)
    data = JSON.parse(forecast_json) rescue (return { error: "Invalid forecast JSON" }.to_json)
    historical = data["historical"] || []
    forecast = data["forecast"] || []
    model = data["model"] || "chronos"

    traces = []

    if historical.any?
      traces << {
        x: historical.map { |h| h["day"] },
        y: historical.map { |h| (h["total_cents"] || 0) / 100.0 },
        name: "Historical",
        mode: "lines+markers",
        line: { color: "#3b82f6" },
        type: "scatter"
      }
    end

    if forecast.any?
      traces << {
        x: forecast.map { |f| f["day"] },
        y: forecast.map { |f| (f["predicted_cents"] || 0) / 100.0 },
        name: "Forecast",
        mode: "lines+markers",
        line: { color: "#10b981", dash: "dash" },
        type: "scatter"
      }
      traces << {
        x: forecast.map { |f| f["day"] } + forecast.reverse.map { |f| f["day"] },
        y: forecast.map { |f| (f["high_estimate_cents"] || 0) / 100.0 } +
           forecast.reverse.map { |f| (f["low_estimate_cents"] || 0) / 100.0 },
        fill: "toself",
        fillcolor: "rgba(16, 185, 129, 0.15)",
        line: { color: "rgba(0,0,0,0)" },
        name: "Confidence interval (P10-P90)",
        type: "scatter"
      }
    end

    plotly_json(
      data: traces,
      layout: dark_layout(title: "Cost Forecast — #{model}", xaxis_title: "Date", yaxis_title: "Cost (USD)")
    )
  end
end
