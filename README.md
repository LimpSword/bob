# Bill or Bob

Cloud Cost Intelligence Agent that detects spending anomalies, investigates root causes, and proposes actionable fixes.

## What it does

- **Anomaly Detection** — Scans AWS cost and CloudWatch metrics for spikes and unusual patterns
- **Root Cause Investigation** — Correlates anomalies with GitHub commits, logs, and deployments
- **Forecasting** — Predicts future costs using Amazon Chronos and Lag-Llama time series models
- **Solutions** — Generates prioritized recommendations (right-sizing, cleanup, config fixes) and can open GitHub PRs with concrete fixes
- **Slack Alerts** — Automatically notifies the team when critical anomalies are found

## Architecture

- **Rails** — Main app, chat API (SSE streaming), background analyst, all agent logic
- **Python micro-service** — ML forecasting only (Chronos, Lag-Llama)
- **SQLite** — Stores cost records, CloudWatch metrics, logs, commits, anomalies
- **LLM** — Agents powered by Anthropic Claude via langchainrb

## Quick start

```bash
# Install dependencies
bundle install
pip install -r requirements.txt

# Set up .env (AWS credentials, API keys, etc.)
cp .env.example .env

# Start Rails
bin/rails server

# Start Python ML service (separate terminal)
uvicorn app:app --host 0.0.0.0 --port 8000

# Open http://localhost:5173
```

## Stack

Ruby on Rails, langchainrb, Anthropic Claude, Python (FastAPI), Amazon Chronos, Lag-Llama, SQLite, Vite + React
