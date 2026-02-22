"""FastAPI micro-service — ML forecasting only (Chronos + Lag-Llama).

All agent logic, chat, background analysis, and SSE streaming are now handled by Rails.
This service only exposes /forecast/* endpoints called by Ruby's ForecastTools.
"""

import json
import logging

from fastapi import FastAPI
from pydantic import BaseModel

from tools.forecast_tools import forecast_costs as _forecast_costs, compare_forecasts as _compare_forecasts
from tools.llag_lama_tool import forecast_with_lagllama as _forecast_lagllama

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("bill-or-bob-ml")

app = FastAPI(title="Bill or Bob — ML Forecast Service")


# --- Request models ---

class ForecastCostsRequest(BaseModel):
    service: str = ""
    resource_id: str = ""
    days_history: int = 14
    days_ahead: int = 7
    model_size: str = "tiny"


class CompareForecastsRequest(BaseModel):
    service: str = ""
    days_history: int = 14
    days_ahead: int = 7


class LagLlamaRequest(BaseModel):
    history_values: str
    horizon: int = 7


# --- Endpoints ---

@app.post("/forecast/costs")
async def forecast_costs(req: ForecastCostsRequest):
    """Run Chronos time series forecast."""
    result = _forecast_costs.invoke({
        "service": req.service,
        "resource_id": req.resource_id,
        "days_history": req.days_history,
        "days_ahead": req.days_ahead,
        "model_size": req.model_size,
    })
    try:
        return json.loads(result)
    except (json.JSONDecodeError, TypeError):
        return {"result": result}


@app.post("/forecast/compare")
async def compare_forecasts(req: CompareForecastsRequest):
    """Compare Chronos tiny vs small model forecasts."""
    result = _compare_forecasts.invoke({
        "service": req.service,
        "days_history": req.days_history,
        "days_ahead": req.days_ahead,
    })
    try:
        return json.loads(result)
    except (json.JSONDecodeError, TypeError):
        return {"result": result}


@app.post("/forecast/lagllama")
async def forecast_lagllama(req: LagLlamaRequest):
    """Run Lag-Llama probabilistic forecast."""
    result = _forecast_lagllama.invoke({
        "history_values": req.history_values,
        "horizon": req.horizon,
    })
    return {"result": result}


@app.get("/health")
async def health():
    return {"status": "ok", "service": "ml-forecast"}
