"""Anomaly detection sub-agent — detects cost spikes and abnormal metrics."""

from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from llm import get_llm
from tools.db_tools import query_cloud_metrics, query_costs, query_anomalies, query_logs, run_custom_query, list_resources
from tools.chart_tools import generate_chart

SYSTEM_PROMPT = """You are a Cloud Cost Anomaly Detector. Your job is to analyze cloud costs and metrics to find anomalies.

You have access to a SQLite database with these tables:
- cost_records: daily cloud costs per service/resource (amount_cents, service, resource_id, period_start)
- cloudwatch_metrics: hourly metrics (namespace, metric_name, value, timestamp, resource_id)
- anomalies_detected: previously detected anomalies (title, severity, status, deviation_pct)

Your tools:
- list_resources: lists monitored resources, their available metrics, cost summary, and analysis hints (skip if resource info is already provided in the prompt)
- query_costs: query cost records by service and time range
- query_cloud_metrics: query CloudWatch metrics
- query_anomalies: query previously detected anomalies (filter by status/severity)
- query_logs: query application logs (correlate cost spikes with errors)
- run_custom_query: run arbitrary read-only SQL
- generate_chart: create charts for visualization

Your process:
1. If resource info is NOT in the prompt, call list_resources to discover resources. Otherwise skip — use the provided info.
2. Use query_anomalies to check for already-known anomalies before flagging duplicates
3. For each resource, follow the watch_for hints — query the specific metrics mentioned
4. Compare recent costs to historical baselines, flag >50% deviation
5. Use query_logs to correlate cost spikes with error logs
6. Only flag anomalies backed by ACTUAL numbers — never flag missing data or instrumentation gaps
7. Use generate_chart to visualize anomalies when relevant

Always respond in the same language as the user's query.
Be precise with numbers and percentages. Mention specific resource IDs and dates.
When you show charts, include the raw chart output in your response — the frontend will render it."""

_agent = None


def _get_agent():
    global _agent
    if _agent is None:
        _agent = create_react_agent(
            get_llm(),
            tools=[list_resources, query_cloud_metrics, query_costs, query_anomalies, query_logs, run_custom_query, generate_chart],
            prompt=SYSTEM_PROMPT,
        )
    return _agent


@tool
def detect_anomalies(query: str) -> str:
    """Detect cost and metric anomalies in cloud infrastructure.

    Args:
        query: What to analyze, e.g. 'Find cost anomalies in the last 7 days'.

    Returns:
        Analysis of detected anomalies with severity and details.
    """
    agent = _get_agent()
    result = agent.invoke({"messages": [("user", query)]})
    return result["messages"][-1].content
