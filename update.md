# Bill — Tour d'horizon du projet

## Architecture actuelle

Deux serveurs qui tournent en parallèle :

| Couche | Techno | Port | Rôle |
|--------|--------|------|------|
| **App principale** | FastAPI (Python) | 8000 | Dashboard, chat agent, SSE alerts, background analysis |
| **API data** | Rails (Ruby) | 3000 | Ingestion AWS, API REST, jobs async, analyse commits |

Base de données partagée : **SQLite** (`storage/development.sqlite3`) — 6 tables.

---

## Fichiers Python (10 fichiers)

### Root
| Fichier | Rôle |
|---------|------|
| `app.py` | Serveur FastAPI — endpoints `/chat`, `/stream/alerts`, `/`. Background analyst qui tourne en boucle. |
| `llm.py` | Factory LLM provider-agnostic via LangChain `init_chat_model()` |
| `seed_db.py` | Génère la base SQLite avec 14j de données mock (coûts, métriques, logs, commits, anomalies) |
| `index.html` | UI dashboard + chat agent (servi par FastAPI) |

### Agents (`agents/`)
| Fichier | Rôle | Outils |
|---------|------|--------|
| `orchestrator.py` | Agent principal — route vers les 5 sous-agents | detect_anomalies, investigate_anomaly, propose_solutions, forecast_cloud_costs, send_slack_alert |
| `anomaly_agent.py` | Détecte les anomalies de coûts et métriques | query_cloud_metrics, query_costs, run_custom_query, generate_chart |
| `investigation_agent.py` | Corrèle anomalies avec logs, commits, déploiements | query_logs, query_github_activity, run_custom_query |
| `solution_agent.py` | Génère des recommandations d'optimisation | run_custom_query |
| `forecast_agent.py` | Prédit les coûts futurs avec Amazon Chronos | forecast_costs, compare_forecasts, query_costs, run_custom_query, generate_chart |

### Tools (`tools/`)
| Fichier | Rôle |
|---------|------|
| `db_tools.py` | 5 outils de requête — appel API Rails avec fallback SQLite direct |
| `forecast_tools.py` | Forecasting avec Chronos T5 (tiny + small), intervalles de confiance |
| `chart_tools.py` | Génération de graphiques Plotly (5 types : cost_timeline, cost_by_service, metrics, anomalies, forecast) |
| `slack_tools.py` | Envoi d'alertes Slack via webhook |

---

## Fichiers Ruby/Rails (50+ fichiers)

### Models (`app/models/`) — 7 modèles
| Modèle | Table | Scopes |
|--------|-------|--------|
| `CostRecord` | cost_records | by_period, by_service, daily, hourly |
| `CloudwatchMetric` | cloudwatch_metrics | by_period, by_namespace, by_metric |
| `LogEvent` | log_events | by_period, errors, by_resource |
| `Commit` | commits | search, around_spike, high_risk, by_file, by_tag, recent, by_repo, unanalyzed |
| `AnomalyDetected` | anomalies_detected | open, by_severity, recent |
| `ResourceTag` | resource_tags | for_resource, by_tag |

### Controllers (`app/controllers/`) — 7 controllers
| Controller | Endpoint | Rôle |
|------------|----------|------|
| `ApiController` | `GET /api/costs,metrics,logs,commits,anomalies` | API REST pour l'agent Python |
| `GithubSyncController` | `POST /github/sync` | Sync commits GitHub |
| `CostsController` | `POST /costs/sync` | Ingestion AWS Cost Explorer |
| `CloudwatchController` | `POST /cloudwatch/sync` | Ingestion métriques CloudWatch |
| `LogsController` | `POST /logs/sync` | Ingestion CloudWatch Logs |
| `ResourceTagsController` | `POST /resource_tags/sync` | Sync tags AWS |

### Services (`app/services/`) — 7 services
| Service | Rôle |
|---------|------|
| `CostIngestionService` | Fetch AWS Cost Explorer → DB |
| `CloudwatchIngestionService` | Fetch CloudWatch metrics → DB |
| `LogIngestionService` | Fetch CloudWatch Logs → DB (détection severity auto) |
| `ResourceTagSyncService` | Fetch AWS Resource Tags → DB |
| `GithubSyncService` | Fetch commits GitHub via Octokit → DB |
| `CommitAnalysisService` | Analyse commits avec Claude Sonnet → risk_score, concerns, tags |
| `RealtimeMetricsService` | Requêtes temps réel AWS (non persistées) |

### Jobs (`app/jobs/`) — 2 jobs
| Job | Rôle |
|-----|------|
| `GithubSyncJob` | Async : sync GitHub + lance CommitAnalysisJob pour chaque commit |
| `CommitAnalysisJob` | Async : analyse un commit avec Claude |

### Tests (`test/`) — 18 fichiers de tests
- 5 controller tests, 6 model tests, 7 service tests

---

## Base de données — 6 tables

| Table | Colonnes clés | Données seedées |
|-------|---------------|-----------------|
| `cost_records` | service, resource_id, amount_cents, period_start | 255 records (14j) |
| `cloudwatch_metrics` | namespace, metric_name, value, timestamp, resource_id | 657 records (72h) |
| `log_events` | severity, message, resource_id, event_timestamp | 557 records (72h) |
| `commits` | sha, author, message, risk_score, ai_summary, concerns | 5 commits |
| `anomalies_detected` | title, severity, deviation_pct, resource_id, status | 2 anomalies |
| `resource_tags` | resource_id, tag_key, tag_value, resource_type, region | 10 tags |

---

## Fonctionnalités

- [x] Agent IA multi-agents (orchestrateur + 4 sous-agents)
- [x] Détection d'anomalies de coûts
- [x] Investigation root cause (corrélation logs/commits)
- [x] Recommandations d'optimisation
- [x] Forecasting avec Amazon Chronos (tiny + small)
- [x] Graphiques Plotly interactifs
- [x] Alertes Slack automatiques
- [x] Agent background proactif (scan toutes les 3min)
- [x] Dashboard avec KPIs, alertes live, charts
- [x] Streaming SSE des étapes de l'agent
- [x] API Rails pour l'ingestion AWS
- [x] Analyse de commits avec Claude (risk scoring)
- [x] Fallback SQLite si Rails est down

---

## Ce qui peut migrer de Python vers Ruby

| Composant | Actuellement | Migration possible ? |
|-----------|-------------|---------------------|
| `index.html` | Servi par FastAPI | → Vue Rails (`app/views/dashboard/index.html.erb`) |
| `seed_db.py` | Script Python | → `db/seeds.rb` (Rails natif) |
| `app.py` (routes, SSE) | FastAPI | → Controllers Rails + ActionCable/SSE |
| Slack notifications | `tools/slack_tools.py` | → Service Ruby |
| `agents/*`, `tools/*`, `llm.py` | Python/LangChain | **Non migrable** — LangChain n'existe pas en Ruby |

**Architecture cible** : Rails = app unique (port 3000), Python = micro-service agent en backend (appelé par Rails via HTTP interne).

---

## Explication du projet

Bill est un agent IA de FinOps qui surveille les coûts cloud AWS en temps réel. Contrairement à un simple dashboard, il ne se contente pas d'afficher des chiffres : il détecte les anomalies, en cherche la cause, prédit l'évolution des dépenses et propose des actions concrètes pour réduire la facture. Quand il trouve quelque chose de critique, il alerte l'équipe directement sur Slack.

Le backend Ruby on Rails s'occupe de la collecte des données : il ingère les coûts depuis AWS Cost Explorer, les métriques CloudWatch, les logs applicatifs et les commits GitHub. Chaque commit est analysé par Claude pour évaluer son impact potentiel sur l'infrastructure (score de risque, fichiers sensibles modifiés, concerns). Toutes ces données sont stockées dans une base SQLite partagée.

Côté intelligence, un système multi-agents Python orchestre quatre sous-agents spécialisés via LangChain/LangGraph. L'agent de détection repère les spikes de coûts et les métriques anormales. L'agent d'investigation corrèle ces anomalies avec les logs d'erreur et les déploiements récents pour identifier la cause racine (ex: un commit qui a augmenté le timeout Lambda). L'agent de forecasting utilise Amazon Chronos, un modèle de séries temporelles de Hugging Face, pour prédire les coûts à J+7 avec des intervalles de confiance. Enfin, l'agent de solutions génère des recommandations chiffrées (right-sizing, reserved instances, cleanup).

L'agent est proactif : dès que l'application démarre, il lance automatiquement un cycle d'analyse en background (détection, prévision, recommandations) et pousse les résultats en temps réel vers le dashboard via Server-Sent Events. L'utilisateur voit les alertes apparaître sans avoir à poser de question. Il peut ensuite cliquer sur une alerte pour ouvrir le chat et creuser le sujet avec l'agent.

Le dashboard combine une vue FinOps classique (KPIs, graphiques Plotly, répartition par service) avec un panneau agent conversationnel redimensionnable. L'ensemble forme un outil qui passe du constat passif ("tes coûts ont augmenté") à l'action proactive ("voici pourquoi, voici ce que ça va donner, et voici quoi faire").
