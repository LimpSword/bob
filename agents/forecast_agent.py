"""Forecasting sub-agent — predicts future costs using Chronos models."""

from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from llm import get_llm
from tools.forecast_tools import forecast_costs, compare_forecasts
from tools.llag_lama_tool import forecast_with_lagllama
from tools.db_tools import query_costs, run_custom_query
from tools.chart_tools import generate_chart

SYSTEM_PROMPT = """You are a Cloud Cost Forecasting Specialist. You predict future cloud costs using AI time series models (Amazon Chronos).

Your tools:
- forecast_costs: Predict costs for a service/resource using Chronos (tiny or small model)
- compare_forecasts: Compare predictions from both Chronos tiny and small models
- forecast_with_lagllama: Get a second opinion using the Lag-Llama probabilistic model
- query_costs: Get historical cost data for context
- run_custom_query: Explore the database for additional context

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

Always respond in the same language as the user's query."""

_agent = None


def _get_agent():
    global _agent
    if _agent is None:
        _agent = create_react_agent(
            get_llm(),
            tools=[forecast_costs, compare_forecasts, forecast_with_lagllama, query_costs, run_custom_query, generate_chart],
            prompt=SYSTEM_PROMPT,
        )
    return _agent


@tool
def forecast_cloud_costs(query: str) -> str:
    """Forecast future cloud costs using AI time series models (Chronos).

    Args:
        query: What to forecast, e.g. 'Predict EC2 costs for next week' or 'Compare forecasts for all services'.

    Returns:
        Cost predictions with trend analysis and confidence intervals.
    """
    agent = _get_agent()
    result = agent.invoke({"messages": [("user", query)]})
    return result["messages"][-1].content
