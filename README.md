# Bill or Bob

Cloud Cost Intelligence Agent that detects spending anomalies, investigates root causes, and proposes actionable fixes for AWS infrastructure.

## What it does

- **Anomaly Detection** — Scans AWS costs and CloudWatch metrics for spikes and unusual patterns
- **Root Cause Investigation** — Correlates anomalies with GitHub commits, logs, and deployments
- **Forecasting** — Predicts future costs using Amazon Chronos and Lag-Llama time series models
- **Solutions** — Generates prioritized recommendations with estimated savings, can open GitHub PRs with concrete fixes
- **Slack Alerts** — Notifies the team when critical anomalies are found
- **Dashboard** — Interactive UI with cost trends, service breakdowns, anomaly drill-downs, and AI chat

## Architecture

```
┌─────────────────────────────────────────────────┐
│  React + Vite (frontend)                        │
│  Charts (Recharts/Plotly) · AI Chat · Dashboard │
└──────────────────┬──────────────────────────────┘
                   │ SSE / REST
┌──────────────────▼──────────────────────────────┐
│  Rails 8 (backend)                              │
│  Orchestrator Agent                             │
│    ├── Anomaly Agent                            │
│    ├── Investigation Agent                      │
│    ├── Solution Agent                           │
│    └── Forecast Agent ──► Python ML service     │
│                            (Chronos, Lag-Llama) │
│  Background Analyst (180s loop)                 │
│  Data Ingestion (Cost Explorer, CloudWatch,     │
│    CloudWatch Logs, GitHub commits)             │
└──────────────────┬──────────────────────────────┘
                   │
          SQLite · Solid Queue/Cache/Cable
```

**Agents** are built with langchainrb and use tool-calling to query the database, generate charts, call the forecast service, and send Slack notifications. The orchestrator routes user queries to the right sub-agent.

**Background Analyst** runs continuously, scanning for new anomalies and pushing real-time alerts via SSE.

## Stack

| Layer | Tech |
|-------|------|
| Backend | Ruby on Rails 8, Puma, Solid Queue/Cache/Cable, SQLite |
| AI | langchainrb, Google Gemini / Anthropic Claude (configurable) |
| ML Forecasting | Python, FastAPI, Amazon Chronos, Lag-Llama |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Recharts, Plotly |
| Data Sources | AWS Cost Explorer, CloudWatch Metrics & Logs, GitHub API |
| Deployment | Kamal, Thruster |

## Quick start

```bash
# Ruby deps
bundle install

# Python deps
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Fill in: AWS credentials, LLM API key, GITHUB_TOKEN, etc.

# Start Rails (port 3000)
bin/rails server

# Start Python ML service (port 8000)
uvicorn app:app --host 0.0.0.0 --port 8000

# Start frontend dev server (port 5173, proxies to Rails)
cd frontend && npm install && npm run dev
```

Open http://localhost:5173

## Project structure

```
app/
  agents/        # Orchestrator, Anomaly, Investigation, Solution, Forecast
  tools/         # LangChain tool definitions (DB queries, charts, forecasts, Slack)
  services/      # Data ingestion, background analyst, GitHub sync, PR creation
  controllers/   # Chat (SSE), streaming alerts, REST API, data sync endpoints
  models/        # CostRecord, CloudwatchMetric, LogEvent, Commit, AnomalyDetected, ResourceTag

frontend/src/
  components/    # Dashboard, AIChat, AIMonitorPanel, Charts, ResourceCards, etc.
  hooks/         # useAgentStream (SSE client)
  api.ts         # API client

tools/           # Python forecast implementations (Chronos, Lag-Llama)
app.py           # FastAPI entry point for ML service
```
