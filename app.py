"""FastAPI app — serves the chat UI and agent endpoints."""

from fastapi import FastAPI
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel
from pathlib import Path

from agents.orchestrator import get_graph

app = FastAPI(title="Bill or Bob — Cloud Cost Intelligence")


class ChatRequest(BaseModel):
    message: str


class InvestigateRequest(BaseModel):
    resource_id: str
    time_range: str = "7d"


@app.get("/", response_class=HTMLResponse)
async def index():
    return Path("index.html").read_text()


@app.post("/chat")
async def chat(req: ChatRequest):
    graph = get_graph()
    result = graph.invoke({"messages": [("user", req.message)]})
    response = result["messages"][-1].content
    return {"response": response}


@app.post("/investigate")
async def investigate(req: InvestigateRequest):
    graph = get_graph()
    prompt = (
        f"Investigate the cost anomaly for resource {req.resource_id} "
        f"over the last {req.time_range}. "
        f"Detect anomalies, find root cause, and propose solutions."
    )
    result = graph.invoke({"messages": [("user", prompt)]})
    response = result["messages"][-1].content
    return {"response": response}
