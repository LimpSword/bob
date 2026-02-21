"""FastAPI app — serves the chat UI, agent endpoints, and background analysis."""

import json
import re
import time
import logging
import threading
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel
from pathlib import Path

from agents.orchestrator import get_graph
from agents.anomaly_agent import _get_agent as _get_anomaly_agent
from agents.forecast_agent import _get_agent as _get_forecast_agent
from agents.solution_agent import _get_agent as _get_solution_agent

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("bill-or-bob")

# --- Alert queue: background agent pushes, SSE clients consume ---
MAX_ALERTS = 500
alert_queue: list[dict] = []
alert_lock = threading.Lock()
alert_event = threading.Event()

ANALYSIS_INTERVAL = 180  # seconds between analysis cycles

RAILS_URL = "http://localhost:3000"


def _fetch_cycle_context() -> dict:
    """Fetch resources and GitHub activity once per cycle — avoids repeated API calls."""
    ctx = {"resources": [], "resources_text": "No monitored resources found.", "github_text": "No recent commits."}
    try:
        resp = httpx.get(f"{RAILS_URL}/api/resources", timeout=5)
        resp.raise_for_status()
        resources = resp.json()
        ctx["resources"] = resources
        if resources:
            lines = []
            for r in resources:
                metrics = ", ".join(f"{m['metric_name']} ({m['stat']})" for m in r.get("metrics_available", []))
                cost = r.get("cost_summary_7d_usd")
                cost_str = f"${cost:.2f}" if cost else "no cost data"
                lines.append(
                    f"- {r['resource_id']} ({r.get('resource_type', 'unknown')}): "
                    f"metrics=[{metrics}], 7d cost={cost_str}, "
                    f"hint: {r.get('watch_for', 'n/a')}"
                )
            ctx["resources_text"] = "\n".join(lines)
    except Exception as e:
        logger.warning(f"[AGENT] Failed to fetch resources: {e}")

    try:
        resp = httpx.get(f"{RAILS_URL}/api/commits", params={"days": 7}, timeout=5)
        resp.raise_for_status()
        commits = resp.json()
        if commits:
            lines = []
            for c in commits[:10]:
                risk = c.get("risk_score", "?")
                lines.append(
                    f"- {c.get('sha', '?')[:8]} by {c.get('author', '?')}: "
                    f"{c.get('message', '?')[:80]} (risk: {risk})"
                )
            ctx["github_text"] = "\n".join(lines)
    except Exception as e:
        logger.warning(f"[AGENT] Failed to fetch commits: {e}")

    return ctx


def _build_tasks(ctx: dict) -> list[dict]:
    """Build background analysis tasks — each targets a sub-agent directly (no orchestrator)."""
    res = ctx["resources_text"]
    git = ctx["github_text"]

    return [
        {
            "id": "anomaly_scan",
            "label": "Scanning for anomalies",
            "agent_getter": _get_anomaly_agent,
            "prompt": (
                f"Monitored resources (already fetched — do NOT call list_resources):\n{res}\n\n"
                f"Recent GitHub commits:\n{git}\n\n"
                "For each resource above, query the metrics mentioned in the hints. "
                "Check for already-known anomalies first. "
                "Correlate any metric anomalies with the recent commits above.\n"
                "CRITICAL: Respond ONLY with a raw JSON array. No markdown, no code fences, no prose.\n"
                "Return [] if nothing anomalous.\n"
                "Example: [{\"title\":\"Lambda p90 latency 8x above p50\",\"severity\":\"high\","
                "\"resource_id\":\"image-processor\","
                "\"description\":\"p90=1200ms vs p50=150ms\",\"deviation_pct\":700}]"
            ),
            "alert_type": "anomaly",
        },
        {
            "id": "forecast_scan",
            "label": "Forecasting costs",
            "agent_getter": _get_forecast_agent,
            "prompt": (
                f"Monitored resources:\n{res}\n\n"
                "Forecast costs for the next 7 days for each service that has cost data above. "
                "Skip services with no cost data.\n"
                "CRITICAL: Respond ONLY with a raw JSON array. No markdown, no code fences, no prose.\n"
                "Return [] if no cost data to forecast.\n"
                "Example: [{\"service\":\"lambda\",\"trend\":\"up\",\"trend_pct\":15.2,\"predicted_total_usd\":1234}]"
            ),
            "alert_type": "forecast",
        },
        {
            "id": "recommendation_scan",
            "label": "Generating recommendations",
            "agent_getter": _get_solution_agent,
            "prompt": (
                f"Monitored resources:\n{res}\n\n"
                f"Recent GitHub commits:\n{git}\n\n"
                "Based on the resources, metrics, and commits above, propose up to 3 cost optimizations. "
                "Query the actual metrics and costs to back your recommendations with real numbers.\n"
                "DO NOT create pull requests — only return recommendations.\n"
                "CRITICAL: Respond ONLY with a raw JSON array. No markdown, no code fences, no prose.\n"
                "Return [] if no actionable recommendations.\n"
                "Example: [{\"title\":\"Optimize Lambda memory\",\"priority\":\"high\",\"savings_usd\":50,"
                "\"action\":\"Reduce memory to 256MB\","
                "\"reason\":\"image-processor averaged 120ms duration — memory overprovisioned\"}]"
            ),
            "alert_type": "recommendation",
        },
    ]


def _extract_json_array(text: str) -> list | None:
    """Try hard to extract a JSON array from agent output that may contain markdown."""
    cleaned = text.strip()
    # Direct parse
    try:
        result = json.loads(cleaned)
        if isinstance(result, list):
            return result
        if isinstance(result, dict):
            return [result]
    except json.JSONDecodeError:
        pass
    # Strip markdown code fences
    if "```" in cleaned:
        match = re.search(r"```(?:json)?\s*\n?(.*?)```", cleaned, re.DOTALL)
        if match:
            try:
                result = json.loads(match.group(1).strip())
                if isinstance(result, list):
                    return result
                if isinstance(result, dict):
                    return [result]
            except json.JSONDecodeError:
                pass
    # Find first [...] in the text
    match = re.search(r"\[.*\]", cleaned, re.DOTALL)
    if match:
        try:
            result = json.loads(match.group(0))
            if isinstance(result, list):
                return result
        except json.JSONDecodeError:
            pass
    return None


def _push_alert(alert: dict):
    with alert_lock:
        alert_queue.append(alert)
        if len(alert_queue) > MAX_ALERTS:
            del alert_queue[: len(alert_queue) - MAX_ALERTS]
    alert_event.set()


def _background_analyst():
    """Runs in a background thread — calls sub-agents directly (bypasses orchestrator)."""
    logger.info("[AGENT] Background analyst starting in 3s...")
    time.sleep(3)  # let the app start
    logger.info("[AGENT] Starting analysis loop.")

    while True:
        # Fetch context once per cycle
        ctx = _fetch_cycle_context()
        resource_count = len(ctx["resources"])
        logger.info(f"[AGENT] Cycle start: {resource_count} resource(s)")

        if not resource_count:
            logger.info("[AGENT] No resources — skipping cycle.")
            _push_alert({"type": "cycle_complete", "timestamp": time.time()})
            time.sleep(ANALYSIS_INTERVAL)
            continue

        tasks = _build_tasks(ctx)

        for task in tasks:
            try:
                logger.info(f"[AGENT] Starting task: {task['id']}")
                _push_alert({
                    "type": "thinking",
                    "action": "start",
                    "content": task["label"],
                })

                agent = task["agent_getter"]()
                start = time.time()
                content = ""
                last_tool_name = ""

                for event in agent.stream(
                    {"messages": [("user", task["prompt"])]},
                    stream_mode="updates",
                    config={"recursion_limit": 12},
                ):
                    for node_name, node_data in event.items():
                        for msg in node_data.get("messages", []):
                            # Emit tool-call descriptions
                            if hasattr(msg, "tool_calls") and msg.tool_calls:
                                for tc in msg.tool_calls:
                                    last_tool_name = tc.get("name", "")
                                    # Skip emitting list_resources calls — context already loaded
                                    if last_tool_name == "list_resources":
                                        continue
                                    label = _describe_tool_call(tc)
                                    _push_alert({
                                        "type": "thinking",
                                        "action": "investigating",
                                        "content": label,
                                    })
                            # Emit tool result summaries
                            if msg.type == "tool" and msg.content:
                                if last_tool_name == "list_resources":
                                    continue
                                summary = _summarize_tool_result(
                                    last_tool_name or getattr(msg, "name", ""),
                                    msg.content,
                                )
                                if summary:
                                    _push_alert({
                                        "type": "thinking",
                                        "action": "found",
                                        "content": summary,
                                    })
                            # Capture final AI response
                            if msg.type == "ai" and not getattr(msg, "tool_calls", None) and msg.content:
                                content = msg.content

                elapsed = time.time() - start
                logger.info(f"[AGENT] Task {task['id']} done in {elapsed:.1f}s — {len(content)} chars")

                # Parse JSON from the agent response
                items = _extract_json_array(content)
                if items is not None:
                    for item in items:
                        _push_alert({
                            "type": task["alert_type"],
                            "data": item,
                            "timestamp": time.time(),
                        })
                    if not items:
                        logger.info(f"[AGENT] {task['id']}: no findings")
                elif content.strip():
                    logger.warning(f"[AGENT] {task['id']} returned non-JSON: {content[:200]}")
                    _push_alert({
                        "type": task["alert_type"],
                        "data": {"title": task["label"], "description": content[:500]},
                        "timestamp": time.time(),
                    })

            except Exception as e:
                logger.error(f"[AGENT] Task {task['id']} FAILED: {e}")
                _push_alert({
                    "type": "error",
                    "content": f"{task['label']} failed: {str(e)[:200]}",
                })

            time.sleep(2)

        logger.info(f"[AGENT] Cycle complete. Next in {ANALYSIS_INTERVAL}s.")
        _push_alert({"type": "cycle_complete", "timestamp": time.time()})
        time.sleep(ANALYSIS_INTERVAL)


# --- App lifecycle ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    t = threading.Thread(target=_background_analyst, daemon=True)
    t.start()
    yield


app = FastAPI(title="Bill or Bob — Cloud Cost Intelligence", lifespan=lifespan)


class ChatRequest(BaseModel):
    message: str


TOOL_LABELS = {
    "detect_anomalies": "Running anomaly detection...",
    "investigate_anomaly": "Investigating root cause...",
    "propose_solutions": "Analyzing optimization opportunities...",
    "forecast_cloud_costs": "Running cost forecast...",
    "query_costs": "Pulling cost data...",
    "query_cloud_metrics": "Checking CloudWatch metrics...",
    "query_logs": "Scanning logs...",
    "query_github_activity": "Reviewing recent commits...",
    "run_custom_query": "Running database query...",
    "forecast_costs": "Running Chronos forecast...",
    "compare_forecasts": "Comparing forecast models...",
    "generate_chart": "Building chart...",
    "send_slack_alert": "Sending Slack alert...",
    "list_resources": "Loading resource inventory...",
}


def _describe_tool_call(tc: dict) -> str:
    """Build a specific, human-readable description from tool name + args."""
    name = tc.get("name", "")
    args = tc.get("args", {})
    if name == "list_resources":
        return "Loading resource inventory..."
    if name == "query_costs":
        days = args.get("days", "")
        svc = args.get("service", "")
        if svc and days:
            return f"Pulling {svc} costs for the last {days} days..."
        if days:
            return f"Pulling cost data for the last {days} days..."
        if svc:
            return f"Looking at {svc} costs..."
        return "Querying cost data..."
    if name == "query_cloud_metrics":
        metric = args.get("metric_name", "")
        res = args.get("resource_id", "")
        stat = args.get("stat", "")
        parts = []
        if metric:
            parts.append(metric)
        if stat:
            parts.append(f"({stat})")
        if res:
            parts.append(f"for {res}")
        return f"Checking CloudWatch {' '.join(parts)}..." if parts else "Querying CloudWatch metrics..."
    if name == "query_logs":
        res = args.get("resource_id", args.get("function_name", ""))
        if res:
            return f"Scanning logs for {res}..."
        return "Scanning logs..."
    if name == "query_github_activity":
        repo = args.get("repo", "")
        if repo:
            return f"Checking recent commits on {repo}..."
        return "Checking GitHub activity..."
    if name == "detect_anomalies":
        q = args.get("query", "")
        if "image-processor" in q or "lambda" in q.lower():
            return "Analyzing Lambda metrics for anomalies..."
        return "Running anomaly detection..."
    if name == "investigate_anomaly":
        rid = args.get("resource_id", args.get("anomaly_id", ""))
        if rid:
            return f"Investigating root cause for {rid}..."
        return "Investigating root cause..."
    if name == "forecast_cloud_costs" or name == "forecast_costs":
        svc = args.get("service", "")
        if svc:
            return f"Running Chronos forecast model on {svc}..."
        return "Running Chronos forecast model..."
    if name == "propose_solutions":
        return "Analyzing optimization opportunities..."
    if name == "generate_chart":
        return "Building visualization..."
    return TOOL_LABELS.get(name, f"Using {name}...")


def _summarize_tool_result(tool_name: str, content: str, max_len: int = 200) -> str | None:
    """Extract a brief human-readable finding from a tool result."""
    if not content or len(content) < 10:
        return None
    try:
        data = json.loads(content) if isinstance(content, str) else content
    except (json.JSONDecodeError, TypeError):
        data = None

    if tool_name == "list_resources" and isinstance(data, list):
        if not data:
            return "No monitored resources found"
        names = [r.get("resource_id", "?") for r in data if isinstance(r, dict)]
        return f"Monitoring {len(data)} resource(s): {', '.join(names[:5])}"

    if tool_name == "query_costs" and isinstance(data, list) and data:
        total = sum(r.get("amount_cents", 0) for r in data if isinstance(r, dict)) / 100
        services = set(r.get("service", "") for r in data if isinstance(r, dict))
        services.discard("")
        if services:
            return f"Got cost data: ${total:,.0f} across {', '.join(sorted(services))}"
        return f"Got cost data: ${total:,.0f} total"

    if tool_name == "query_cloud_metrics" and isinstance(data, list) and data:
        values = [r.get("value", 0) for r in data if isinstance(r, dict) and r.get("value") is not None]
        if values:
            mn, mx = min(values), max(values)
            if mn == mx:
                return f"Metric values: constant at {mn:,.1f}"
            return f"Metric values: range {mn:,.1f} - {mx:,.1f} ({len(values)} points)"
        return f"Got {len(data)} metric data points"

    if tool_name == "query_logs" and isinstance(data, list):
        return f"Found {len(data)} log entries" if data else "No relevant logs found"

    if tool_name == "detect_anomalies" and isinstance(data, list):
        if not data:
            return "No anomalies detected"
        titles = [a.get("title", "?") for a in data[:3] if isinstance(a, dict)]
        return f"Found {len(data)} anomaly(s): {'; '.join(titles)}"

    if tool_name in ("forecast_cloud_costs", "forecast_costs") and isinstance(data, dict):
        trend = data.get("trend", "")
        pct = data.get("trend_pct", "")
        svc = data.get("service", "")
        if trend and pct:
            return f"{svc} forecast: trending {trend} {pct}%"

    if tool_name == "query_github_activity" and isinstance(data, list):
        if not data:
            return "No recent GitHub activity"
        return f"Found {len(data)} recent commits/PRs"

    # Generic fallback: only show data summaries, not prose
    if isinstance(data, list):
        if not data:
            return None
        return f"Got {len(data)} result(s)"
    if isinstance(data, dict) and data:
        return f"Got result with {len(data)} field(s)"
    return None


def _stream_agent(message: str):
    graph = get_graph()
    last_tool_name = ""
    for event in graph.stream(
        {"messages": [("user", message)]},
        stream_mode="updates",
    ):
        for node_name, node_data in event.items():
            messages = node_data.get("messages", [])
            for msg in messages:
                if hasattr(msg, "tool_calls") and msg.tool_calls:
                    for tc in msg.tool_calls:
                        last_tool_name = tc.get("name", "")
                        label = _describe_tool_call(tc)
                        yield f"data: {json.dumps({'type': 'step', 'content': label})}\n\n"
                if msg.type == "tool" and msg.content:
                    summary = _summarize_tool_result(
                        last_tool_name or getattr(msg, "name", ""),
                        msg.content,
                    )
                    if summary:
                        yield f"data: {json.dumps({'type': 'step', 'content': summary, 'found': True})}\n\n"
                if msg.type == "ai" and not getattr(msg, "tool_calls", None) and msg.content:
                    yield f"data: {json.dumps({'type': 'answer', 'content': msg.content})}\n\n"
    yield "data: [DONE]\n\n"


def _stream_alerts():
    """SSE stream that pushes background analysis alerts to clients."""
    with alert_lock:
        last_idx = len(alert_queue)  # skip history, only stream new events
    while True:
        alert_event.wait(timeout=30)
        with alert_lock:
            # If queue was pruned, clamp last_idx to avoid missing/replaying
            if last_idx > len(alert_queue):
                last_idx = len(alert_queue)
            new_alerts = alert_queue[last_idx:]
            last_idx = len(alert_queue)
        for alert in new_alerts:
            yield f"data: {json.dumps(alert, default=str)}\n\n"
        if not new_alerts:
            yield f"data: {json.dumps({'type': 'heartbeat'})}\n\n"
        alert_event.clear()


@app.get("/", response_class=HTMLResponse)
async def index():
    return Path("index.html").read_text()


@app.post("/chat")
async def chat(req: ChatRequest):
    return StreamingResponse(
        _stream_agent(req.message),
        media_type="text/event-stream",
    )


@app.get("/stream/alerts")
async def stream_alerts():
    return StreamingResponse(
        _stream_alerts(),
        media_type="text/event-stream",
    )
