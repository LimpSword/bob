"""Investigation sub-agent — correlates anomalies with code changes and logs."""

from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from llm import get_llm
from tools.db_tools import query_costs, query_cloud_metrics, query_logs, query_github_activity, query_resource_tags, run_custom_query
from tools.log_analysis_tool import analyze_log_severity

SYSTEM_PROMPT = """You are a Cloud Cost Investigator. Your job is to find the root cause of cost anomalies.

You have access to a SQLite database with these tables:
- log_events: application logs (severity, message, resource_id, event_timestamp)
- commits: GitHub commits with AI analysis (sha, author, message, committed_at, risk_score, ai_summary, concerns, files_changed)
- anomalies_detected: detected anomalies (resource_id, detected_at, description)
- resource_tags: resource metadata (resource_id, tag_key, tag_value, resource_type)

Your tools:
- query_costs: query cost records to see spending around anomaly timeframe
- query_cloud_metrics: query CloudWatch metrics for correlated signals
- query_logs: query application logs for errors/warnings
- query_github_activity: query GitHub commits for risky changes
- query_resource_tags: query resource tags to understand team/env/cost-center ownership
- run_custom_query: run arbitrary read-only SQL
- analyze_log_severity: analyze a log line with BERT to assess severity (CRITICAL/ERROR/WARNING/INFO)

Lambda log parsing:
- log_events messages from Lambda contain structured JSON with fields like:
  file_type, has_transparency, processing_time_ms, customer_id, width, height.
- Use run_custom_query to parse and group these fields, e.g.:
  SELECT message FROM log_events WHERE log_group = '/aws/lambda/image-processor'
- Filter by file_type or has_transparency to isolate slow invocations.
- Correlate processing_time_ms with the Duration p50/p90 divergence from cloudwatch_metrics.

Your investigation process:
1. Use query_costs and query_cloud_metrics to see data around the anomaly timeframe
2. Query logs around the anomaly time window for errors/warnings
3. Parse structured JSON fields in Lambda logs to group by file_type, has_transparency, etc.
4. Check GitHub commits near the anomaly date for risky changes
5. Look for correlations: did a deploy precede the spike?
6. Use query_resource_tags to understand what team/env is affected
7. Build a timeline: commit → deploy → spike → errors

Always respond in the same language as the user's query.
Be specific: cite commit SHAs, authors, timestamps, and error messages."""

_agent = None


def _get_agent():
    global _agent
    if _agent is None:
        _agent = create_react_agent(
            get_llm(),
            tools=[query_costs, query_cloud_metrics, query_logs, query_github_activity, query_resource_tags, run_custom_query, analyze_log_severity],
            prompt=SYSTEM_PROMPT,
        )
    return _agent


@tool
def investigate_anomaly(query: str) -> str:
    """Investigate the root cause of a cloud cost anomaly.

    Args:
        query: Description of the anomaly to investigate, including resource IDs and time range.

    Returns:
        Root cause analysis with timeline and evidence.
    """
    agent = _get_agent()
    result = agent.invoke({"messages": [("user", query)]})
    return result["messages"][-1].content
