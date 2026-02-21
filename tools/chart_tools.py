"""Chart generation tools — returns Plotly JSON for the frontend to render."""

import json
import sqlite3
import os
from langchain_core.tools import tool
from dotenv import load_dotenv
import plotly.graph_objects as go
import plotly.io as pio

load_dotenv()

DB_PATH = os.getenv("DB_PATH", "./storage/development.sqlite3")


def _sql_query(sql: str, params: tuple = ()) -> list[dict]:
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    rows = conn.execute(sql, params).fetchall()
    result = [dict(r) for r in rows]
    conn.close()
    return result


@tool
def generate_chart(chart_type: str, service: str = "", resource_id: str = "", days: int = 14, title: str = "") -> str:
    """Generate an interactive Plotly chart from cloud data.

    Args:
        chart_type: Type of chart. One of:
            - 'cost_timeline': Daily costs over time (line chart)
            - 'cost_by_service': Cost breakdown by service (bar chart)
            - 'metrics_timeline': CloudWatch metrics over time (line chart)
            - 'anomaly_overview': Anomalies with severity (bar chart)
            - 'forecast': Cost forecast with confidence intervals (requires forecast data in title as JSON)
        service: Filter by service name (e.g. 'ec2', 'lambda'). Empty = all.
        resource_id: Filter by resource ID. Empty = all.
        days: Number of days of data to show.
        title: Chart title. For 'forecast' type, pass the forecast JSON data here.

    Returns:
        Plotly chart as JSON string (to be rendered by the frontend).
    """
    if chart_type == "cost_timeline":
        return _cost_timeline(service, resource_id, days, title)
    elif chart_type == "cost_by_service":
        return _cost_by_service(days, title)
    elif chart_type == "metrics_timeline":
        return _metrics_timeline(service, resource_id, days, title)
    elif chart_type == "anomaly_overview":
        return _anomaly_overview(title)
    elif chart_type == "forecast":
        return _forecast_chart(title)
    else:
        return json.dumps({"error": f"Unknown chart type: {chart_type}"})


def _cost_timeline(service: str, resource_id: str, days: int, title: str) -> str:
    conditions = [f"period_start >= datetime('now', '-{days} days')"]
    params = []
    if service:
        conditions.append("service LIKE ?")
        params.append(f"%{service}%")
    if resource_id:
        conditions.append("resource_id = ?")
        params.append(resource_id)

    rows = _sql_query(
        f"""SELECT date(period_start) as day, service, SUM(amount_cents)/100.0 as cost_usd
            FROM cost_records WHERE {' AND '.join(conditions)}
            GROUP BY day, service ORDER BY day""",
        tuple(params),
    )

    services = sorted(set(r["service"] for r in rows))
    fig = go.Figure()
    for svc in services:
        svc_data = [r for r in rows if r["service"] == svc]
        fig.add_trace(go.Scatter(
            x=[r["day"] for r in svc_data],
            y=[r["cost_usd"] for r in svc_data],
            name=svc,
            mode="lines+markers",
        ))

    fig.update_layout(
        title=title or "Daily Costs Over Time",
        xaxis_title="Date", yaxis_title="Cost (USD)",
        template="plotly_dark",
    )
    return "%%CHART%%" + pio.to_json(fig)


def _cost_by_service(days: int, title: str) -> str:
    rows = _sql_query(
        f"""SELECT service, SUM(amount_cents)/100.0 as total_usd
            FROM cost_records WHERE period_start >= datetime('now', '-{days} days')
            GROUP BY service ORDER BY total_usd DESC"""
    )

    fig = go.Figure(data=[go.Bar(
        x=[r["service"] for r in rows],
        y=[r["total_usd"] for r in rows],
        marker_color=["#3b82f6", "#ef4444", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"],
    )])
    fig.update_layout(
        title=title or f"Cost by Service (last {days} days)",
        xaxis_title="Service", yaxis_title="Total Cost (USD)",
        template="plotly_dark",
    )
    return "%%CHART%%" + pio.to_json(fig)


def _metrics_timeline(service: str, resource_id: str, days: int, title: str) -> str:
    conditions = [f"timestamp >= datetime('now', '-{days} days')"]
    params = []
    if service:
        conditions.append("namespace LIKE ?")
        params.append(f"%{service}%")
    if resource_id:
        conditions.append("resource_id = ?")
        params.append(resource_id)

    rows = _sql_query(
        f"""SELECT timestamp, metric_name, value, unit, resource_id
            FROM cloudwatch_metrics WHERE {' AND '.join(conditions)}
            ORDER BY timestamp""",
        tuple(params),
    )

    metrics = sorted(set(r["metric_name"] for r in rows))
    fig = go.Figure()
    for m in metrics:
        m_data = [r for r in rows if r["metric_name"] == m]
        fig.add_trace(go.Scatter(
            x=[r["timestamp"] for r in m_data],
            y=[r["value"] for r in m_data],
            name=f"{m} ({m_data[0]['unit'] if m_data else ''})",
            mode="lines",
        ))

    fig.update_layout(
        title=title or "CloudWatch Metrics",
        xaxis_title="Time", yaxis_title="Value",
        template="plotly_dark",
    )
    return "%%CHART%%" + pio.to_json(fig)


def _anomaly_overview(title: str) -> str:
    rows = _sql_query(
        "SELECT title, severity, deviation_pct, status FROM anomalies_detected ORDER BY detected_at DESC LIMIT 20"
    )

    colors = {"critical": "#ef4444", "high": "#f59e0b", "medium": "#3b82f6", "low": "#10b981"}
    fig = go.Figure(data=[go.Bar(
        x=[r["title"][:40] for r in rows],
        y=[r["deviation_pct"] for r in rows],
        marker_color=[colors.get(r["severity"], "#94a3b8") for r in rows],
        text=[f"{r['severity']} ({r['status']})" for r in rows],
    )])
    fig.update_layout(
        title=title or "Detected Anomalies — Deviation %",
        xaxis_title="Anomaly", yaxis_title="Deviation (%)",
        template="plotly_dark",
    )
    return "%%CHART%%" + pio.to_json(fig)


def _forecast_chart(forecast_json: str) -> str:
    try:
        data = json.loads(forecast_json)
    except json.JSONDecodeError:
        return json.dumps({"error": "Invalid forecast JSON"})

    historical = data.get("historical", [])
    forecast = data.get("forecast", [])
    model = data.get("model", "chronos")

    fig = go.Figure()

    if historical:
        fig.add_trace(go.Scatter(
            x=[h["day"] for h in historical],
            y=[h["total_cents"] / 100 for h in historical],
            name="Historical",
            mode="lines+markers",
            line=dict(color="#3b82f6"),
        ))

    if forecast:
        fig.add_trace(go.Scatter(
            x=[f["day"] for f in forecast],
            y=[f["predicted_cents"] / 100 for f in forecast],
            name="Forecast",
            mode="lines+markers",
            line=dict(color="#10b981", dash="dash"),
        ))
        fig.add_trace(go.Scatter(
            x=[f["day"] for f in forecast] + [f["day"] for f in reversed(forecast)],
            y=[f["high_estimate_cents"] / 100 for f in forecast] +
              [f["low_estimate_cents"] / 100 for f in reversed(forecast)],
            fill="toself",
            fillcolor="rgba(16, 185, 129, 0.15)",
            line=dict(color="rgba(0,0,0,0)"),
            name="Confidence interval (P10-P90)",
        ))

    fig.update_layout(
        title=f"Cost Forecast — {model}",
        xaxis_title="Date", yaxis_title="Cost (USD)",
        template="plotly_dark",
    )
    return "%%CHART%%" + pio.to_json(fig)
