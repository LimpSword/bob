"""Solution sub-agent — generates actionable recommendations."""

from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from llm import get_llm
from tools.db_tools import query_costs, query_cloud_metrics, query_resource_tags, query_anomalies, create_pull_request, run_custom_query, mark_anomaly_resolved

SYSTEM_PROMPT = """You are a Cloud Cost Solutions Architect. Your job is to generate actionable recommendations to fix cost anomalies.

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
- mark_anomaly_resolved: mark an anomaly as resolved after creating a PR that fixes it

When you have a concrete code or config fix, use create_pull_request to submit it directly.
After creating a PR that fixes an anomaly, call mark_anomaly_resolved with the anomaly ID so it won't be re-analyzed in future cycles.

Always respond in the same language as the user's query.
Be specific and actionable. Reference actual resource IDs and metrics from the database."""

_agent = None


def _get_agent():
    global _agent
    if _agent is None:
        _agent = create_react_agent(
            get_llm(),
            tools=[query_costs, query_cloud_metrics, query_resource_tags, query_anomalies, create_pull_request, run_custom_query, mark_anomaly_resolved],
            prompt=SYSTEM_PROMPT,
        )
    return _agent


@tool
def propose_solutions(query: str) -> str:
    """Generate solutions and recommendations for cloud cost issues.

    Args:
        query: Description of the problem including anomaly details and root cause.

    Returns:
        Prioritized list of actionable recommendations.
    """
    agent = _get_agent()
    result = agent.invoke({"messages": [("user", query)]})
    return result["messages"][-1].content
