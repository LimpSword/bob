"""Cost forecasting tools using Chronos (Amazon) time series models."""

import os
import json
import sqlite3
from datetime import datetime, timedelta, timezone

import torch
import numpy as np
from chronos import ChronosPipeline
from langchain_core.tools import tool
from dotenv import load_dotenv

load_dotenv()

DB_PATH = os.getenv("DB_PATH", "./storage/development.sqlite3")

# Lazy-loaded models
_models: dict[str, ChronosPipeline] = {}


def _get_model(size: str = "tiny") -> ChronosPipeline:
    if size not in _models:
        model_name = f"amazon/chronos-t5-{size}"
        _models[size] = ChronosPipeline.from_pretrained(
            model_name,
            device_map="cpu",
            dtype=torch.float32,
        )
    return _models[size]


def _get_daily_costs(service: str = "", resource_id: str = "", days: int = 30) -> list[dict]:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conditions = [f"period_start >= datetime('now', '-{days} days')"]
    params = []
    if service:
        conditions.append("service LIKE ?")
        params.append(f"%{service}%")
    if resource_id:
        conditions.append("resource_id = ?")
        params.append(resource_id)

    sql = f"""
        SELECT date(period_start) as day, SUM(amount_cents) as total_cents
        FROM cost_records
        WHERE {' AND '.join(conditions)}
        GROUP BY date(period_start)
        ORDER BY day ASC
    """
    rows = [dict(r) for r in conn.execute(sql, tuple(params)).fetchall()]
    conn.close()
    return rows


@tool
def forecast_costs(service: str = "", resource_id: str = "", days_history: int = 14, days_ahead: int = 7, model_size: str = "tiny") -> str:
    """Forecast future cloud costs using the Chronos time series model.

    Args:
        service: Service to forecast (e.g. 'ec2', 'lambda'). Empty = all services combined.
        resource_id: Specific resource ID. Empty = all resources for the service.
        days_history: Number of days of historical data to use (default 14).
        days_ahead: Number of days to forecast (default 7).
        model_size: Chronos model size — 'tiny' (fast) or 'small' (more accurate).

    Returns:
        JSON with historical data, forecast with confidence intervals, and trend analysis.
    """
    history = _get_daily_costs(service, resource_id, days_history)
    if len(history) < 3:
        return json.dumps({"error": "Not enough historical data for forecasting (need at least 3 days)"})

    values = [row["total_cents"] for row in history]
    context = torch.tensor([values], dtype=torch.float32)

    pipeline = _get_model(model_size)
    forecast = pipeline.predict(context, prediction_length=days_ahead, num_samples=20)
    # forecast shape: (1, num_samples, prediction_length)

    forecast_np = forecast[0].numpy()
    median = np.median(forecast_np, axis=0)
    p10 = np.percentile(forecast_np, 10, axis=0)
    p90 = np.percentile(forecast_np, 90, axis=0)

    last_date = datetime.strptime(history[-1]["day"], "%Y-%m-%d")
    forecast_days = []
    for i in range(days_ahead):
        day = last_date + timedelta(days=i + 1)
        forecast_days.append({
            "day": day.strftime("%Y-%m-%d"),
            "predicted_cents": round(float(median[i])),
            "low_estimate_cents": round(float(p10[i])),
            "high_estimate_cents": round(float(p90[i])),
        })

    avg_historical = sum(values) / len(values)
    avg_forecast = float(np.mean(median))
    trend_pct = ((avg_forecast - avg_historical) / avg_historical) * 100

    result = {
        "model": f"chronos-t5-{model_size}",
        "service": service or "all",
        "resource_id": resource_id or "all",
        "historical": history,
        "forecast": forecast_days,
        "analysis": {
            "avg_daily_cost_historical_cents": round(avg_historical),
            "avg_daily_cost_forecast_cents": round(avg_forecast),
            "trend_pct": round(trend_pct, 1),
            "trend_direction": "up" if trend_pct > 5 else "down" if trend_pct < -5 else "stable",
            "total_forecast_cents": round(float(np.sum(median))),
        }
    }
    return json.dumps(result, default=str)


@tool
def compare_forecasts(service: str = "", days_history: int = 14, days_ahead: int = 7) -> str:
    """Compare cost forecasts between Chronos tiny and small models.

    Args:
        service: Service to forecast (e.g. 'ec2', 'lambda'). Empty = all.
        days_history: Days of historical data to use.
        days_ahead: Days to forecast ahead.

    Returns:
        JSON comparing predictions from both models with confidence intervals.
    """
    history = _get_daily_costs(service, "", days_history)
    if len(history) < 3:
        return json.dumps({"error": "Not enough historical data"})

    values = [row["total_cents"] for row in history]
    context = torch.tensor([values], dtype=torch.float32)

    results = {}
    for size in ["tiny", "small"]:
        pipeline = _get_model(size)
        forecast = pipeline.predict(context, prediction_length=days_ahead, num_samples=20)
        forecast_np = forecast[0].numpy()
        median = np.median(forecast_np, axis=0)
        p10 = np.percentile(forecast_np, 10, axis=0)
        p90 = np.percentile(forecast_np, 90, axis=0)

        last_date = datetime.strptime(history[-1]["day"], "%Y-%m-%d")
        forecast_days = []
        for i in range(days_ahead):
            day = last_date + timedelta(days=i + 1)
            forecast_days.append({
                "day": day.strftime("%Y-%m-%d"),
                "predicted_cents": round(float(median[i])),
                "low_cents": round(float(p10[i])),
                "high_cents": round(float(p90[i])),
            })

        results[f"chronos-t5-{size}"] = {
            "forecast": forecast_days,
            "total_predicted_cents": round(float(np.sum(median))),
            "confidence_spread_avg": round(float(np.mean(p90 - p10))),
        }

    return json.dumps({
        "service": service or "all",
        "historical_days": len(history),
        "models": results,
    }, default=str)
