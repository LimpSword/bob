"""FastAPI app — serves the chat UI, agent endpoints, and background analysis."""

import json
import time
import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel
from pathlib import Path

from agents.orchestrator import get_graph

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("bill-or-bob")

# --- Alert queue: background agent pushes, SSE clients consume ---
MAX_ALERTS = 500
alert_queue: list[dict] = []
alert_lock = threading.Lock()
alert_event = threading.Event()

ANALYSIS_INTERVAL = 180  # seconds between analysis cycles

ANALYSIS_PROMPTS = [
    {
        "id": "anomaly_scan",
        "prompt": (
            "Scan all cloud costs and metrics for the last 7 days. "
            "Detect any anomalies (cost spikes, unusual metrics). "
            "For each anomaly found, give: title, severity (critical/high/medium/low), "
            "resource_id, a short description, and deviation percentage. "
            "Respond ONLY with a JSON array of anomalies. No markdown, no explanation. "
            "Example: [{\"title\":\"...\",\"severity\":\"high\",\"resource_id\":\"...\",\"description\":\"...\",\"deviation_pct\":123}]"
        ),
        "alert_type": "anomaly",
    },
    {
        "id": "forecast_scan",
        "prompt": (
            "Forecast costs for ec2 and lambda for the next 7 days. "
            "For each service, give: service name, trend direction (up/down/stable), "
            "trend percentage, and predicted total in dollars. "
            "Respond ONLY with a JSON array. No markdown. "
            "Example: [{\"service\":\"ec2\",\"trend\":\"up\",\"trend_pct\":15.2,\"predicted_total_usd\":1234}]"
        ),
        "alert_type": "forecast",
    },
    {
        "id": "recommendation_scan",
        "prompt": (
            "Based on current cloud data, propose the top 3 cost optimization recommendations. "
            "For each: title, priority (critical/high/medium), estimated monthly savings in USD, "
            "a short action description, and a 'reason' field that justifies the recommendation "
            "by referencing the specific data you observed (e.g. actual metric values, cost figures, utilization %). "
            "Respond ONLY with a JSON array. No markdown. "
            "Example: [{\"title\":\"...\",\"priority\":\"high\",\"savings_usd\":500,\"action\":\"...\","
            "\"reason\":\"EC2 i-abc averaged 8% CPU over 7d while costing $340/mo\"}]"
        ),
        "alert_type": "recommendation",
    },
    {
        "id": "performance_scan",
        "prompt": (
            "Analyze Lambda performance: query cloudwatch_metrics for the image-processor Lambda "
            "Duration with stat='p50' and stat='p90' over the last 24 hours. "
            "Compare p50 vs p90 — if p90 is more than 3x p50, flag it as a latency regression. "
            "Then check Lambda logs for structured JSON fields (file_type, has_transparency, "
            "processing_time_ms) to identify which input types are slow. "
            "Respond ONLY with a JSON array of findings. No markdown. "
            "Example: [{\"title\":\"P90 latency spike\",\"severity\":\"high\",\"resource_id\":\"image-processor\","
            "\"description\":\"p90=1200ms vs p50=150ms, PNG transparency inputs 8x slower\",\"deviation_pct\":700}]"
        ),
        "alert_type": "anomaly",
    },
]


def _push_alert(alert: dict):
    with alert_lock:
        alert_queue.append(alert)
        if len(alert_queue) > MAX_ALERTS:
            del alert_queue[: len(alert_queue) - MAX_ALERTS]
    alert_event.set()


def _background_analyst():
    """Runs in a background thread — cycles through analysis prompts."""
    logger.info("[AGENT] Background analyst starting in 3s...")
    time.sleep(3)  # let the app start
    logger.info("[AGENT] Initializing graph...")
    graph = get_graph()
    logger.info("[AGENT] Graph ready. Starting analysis loop.")

    while True:
        for task in ANALYSIS_PROMPTS:
            try:
                logger.info(f"[AGENT] Starting task: {task['id']}")
                _push_alert({
                    "type": "status",
                    "content": f"Analysing: {task['id'].replace('_', ' ')}...",
                })

                start = time.time()
                content = ""
                for event in graph.stream(
                    {"messages": [("user", task["prompt"])]},
                    stream_mode="updates",
                    config={"recursion_limit": 100},
                ):
                    for node_name, node_data in event.items():
                        for msg in node_data.get("messages", []):
                            # Emit tool call steps so frontend shows live activity
                            if hasattr(msg, "tool_calls") and msg.tool_calls:
                                for tc in msg.tool_calls:
                                    tool_name = tc.get("name", "")
                                    label = TOOL_LABELS.get(tool_name, f"Using {tool_name}...")
                                    _push_alert({
                                        "type": "status",
                                        "content": f"{task['id'].replace('_', ' ').title()}: {label}",
                                    })
                            # Capture the final AI response
                            if msg.type == "ai" and not getattr(msg, "tool_calls", None) and msg.content:
                                content = msg.content
                elapsed = time.time() - start
                logger.info(f"[AGENT] Task {task['id']} done in {elapsed:.1f}s — response length: {len(content)}")

                # Try to parse JSON from the agent response
                try:
                    # Strip markdown code fences if present
                    cleaned = content.strip()
                    if cleaned.startswith("```"):
                        cleaned = cleaned.split("\n", 1)[1]
                        cleaned = cleaned.rsplit("```", 1)[0]
                    items = json.loads(cleaned)
                    if isinstance(items, list):
                        for item in items:
                            _push_alert({
                                "type": task["alert_type"],
                                "data": item,
                                "timestamp": time.time(),
                            })
                    else:
                        _push_alert({
                            "type": task["alert_type"],
                            "data": items,
                            "timestamp": time.time(),
                        })
                except json.JSONDecodeError:
                    # Agent didn't return clean JSON, send as raw text
                    _push_alert({
                        "type": task["alert_type"],
                        "data": {"description": content[:500]},
                        "timestamp": time.time(),
                    })

            except Exception as e:
                logger.error(f"[AGENT] Task {task['id']} FAILED: {e}")
                _push_alert({
                    "type": "error",
                    "content": f"Analysis error ({task['id']}): {str(e)[:200]}",
                })

            time.sleep(2)  # small pause between tasks

        logger.info("[AGENT] Cycle complete. Next cycle in {ANALYSIS_INTERVAL}s.")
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
    "detect_anomalies": "Detecting anomalies...",
    "investigate_anomaly": "Investigating root cause...",
    "propose_solutions": "Generating solutions...",
    "forecast_cloud_costs": "Forecasting costs with Chronos AI...",
    "query_costs": "Querying cost data...",
    "query_cloud_metrics": "Querying CloudWatch metrics...",
    "query_logs": "Scanning logs...",
    "query_github_activity": "Checking GitHub activity...",
    "run_custom_query": "Running database query...",
    "forecast_costs": "Running Chronos time series model...",
    "compare_forecasts": "Comparing forecast models...",
    "generate_chart": "Generating chart...",
    "send_slack_alert": "Sending Slack alert...",
}


def _stream_agent(message: str):
    graph = get_graph()
    for event in graph.stream(
        {"messages": [("user", message)]},
        stream_mode="updates",
    ):
        for node_name, node_data in event.items():
            messages = node_data.get("messages", [])
            for msg in messages:
                if hasattr(msg, "tool_calls") and msg.tool_calls:
                    for tc in msg.tool_calls:
                        tool_name = tc.get("name", "")
                        label = TOOL_LABELS.get(tool_name, f"Using {tool_name}...")
                        yield f"data: {json.dumps({'type': 'step', 'content': label})}\n\n"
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
