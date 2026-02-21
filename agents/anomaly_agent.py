"""Anomaly detection sub-agent — detects cost spikes and abnormal metrics."""

from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from llm import get_llm
from tools.db_tools import query_cloud_metrics, query_costs, run_custom_query
from tools.chart_tools import generate_chart

SYSTEM_PROMPT = """You are a Cloud Cost Anomaly Detector. Your job is to analyze cloud costs and metrics to find anomalies.

You have access to a SQLite database with these tables:
- cost_records: daily cloud costs per service/resource (amount_cents, service, resource_id, period_start)
- cloudwatch_metrics: hourly metrics (namespace, metric_name, value, timestamp, resource_id)
- anomalies_detected: previously detected anomalies (title, severity, status, deviation_pct)

Your process:
1. Query recent costs and compare to historical baselines
2. Look for spikes (>50% deviation from average)
3. Check metrics for correlated anomalies (CPU, memory, invocations)
4. Query the anomalies_detected table for known issues
5. Summarize findings with severity levels
6. Use generate_chart to visualize anomalies and cost trends when relevant

Always respond in the same language as the user's query.
Be precise with numbers and percentages. Mention specific resource IDs and dates.
When you show charts, include the raw chart output in your response — the frontend will render it."""

_agent = None


def _get_agent():
    global _agent
    if _agent is None:
        _agent = create_react_agent(
            get_llm(),
            tools=[query_cloud_metrics, query_costs, run_custom_query, generate_chart],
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
