"""Create and seed the SQLite database from the Rails schema."""
import sqlite3
import json
import random
from datetime import datetime, timedelta

DB_PATH = "storage/development.sqlite3"

conn = sqlite3.connect(DB_PATH)
c = conn.cursor()

# --- Schema ---
c.executescript("""
CREATE TABLE IF NOT EXISTS anomalies_detected (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actual_value REAL,
    anomaly_type TEXT,
    created_at DATETIME NOT NULL,
    description TEXT,
    detected_at DATETIME,
    deviation_pct REAL,
    evidence TEXT,  -- JSON
    expected_value REAL,
    resolved_at DATETIME,
    resource_id TEXT,
    severity TEXT,
    status TEXT,
    title TEXT,
    updated_at DATETIME NOT NULL
);
CREATE INDEX IF NOT EXISTS index_anomalies_detected_on_detected_at ON anomalies_detected(detected_at);
CREATE INDEX IF NOT EXISTS index_anomalies_detected_on_resource_id_and_detected_at ON anomalies_detected(resource_id, detected_at);
CREATE INDEX IF NOT EXISTS index_anomalies_detected_on_status_and_detected_at ON anomalies_detected(status, detected_at);

CREATE TABLE IF NOT EXISTS cloudwatch_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at DATETIME NOT NULL,
    dimensions TEXT,  -- JSON
    granularity TEXT,
    metric_name TEXT,
    namespace TEXT,
    resource_id TEXT,
    stat TEXT,
    timestamp DATETIME,
    unit TEXT,
    updated_at DATETIME NOT NULL,
    value REAL
);
CREATE INDEX IF NOT EXISTS idx_on_namespace_metric_name_timestamp ON cloudwatch_metrics(namespace, metric_name, timestamp);
CREATE INDEX IF NOT EXISTS index_cloudwatch_metrics_on_timestamp_and_resource_id ON cloudwatch_metrics(timestamp, resource_id);

CREATE TABLE IF NOT EXISTS commits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ai_summary TEXT,
    analyzed_at DATETIME,
    author TEXT,
    committed_at DATETIME,
    concerns TEXT,  -- JSON
    created_at DATETIME NOT NULL,
    files_changed TEXT,  -- JSON
    full_diff TEXT,
    key_snippets TEXT,  -- JSON
    message TEXT,
    repository TEXT,
    risk_score INTEGER,
    sha TEXT NOT NULL UNIQUE,
    tags TEXT,  -- JSON
    updated_at DATETIME NOT NULL
);
CREATE INDEX IF NOT EXISTS index_commits_on_committed_at ON commits(committed_at);
CREATE INDEX IF NOT EXISTS index_commits_on_repository ON commits(repository);
CREATE INDEX IF NOT EXISTS index_commits_on_risk_score ON commits(risk_score);

CREATE TABLE IF NOT EXISTS cost_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    amount_cents INTEGER,
    created_at DATETIME NOT NULL,
    currency TEXT DEFAULT 'USD',
    granularity TEXT,
    period_end DATETIME,
    period_start DATETIME,
    resource_id TEXT,
    service TEXT,
    tags TEXT,  -- JSON
    updated_at DATETIME NOT NULL,
    usage_type TEXT
);
CREATE INDEX IF NOT EXISTS index_cost_records_on_period_start_and_resource_id ON cost_records(period_start, resource_id);
CREATE INDEX IF NOT EXISTS index_cost_records_on_service_and_period_start ON cost_records(service, period_start);

CREATE TABLE IF NOT EXISTS log_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at DATETIME NOT NULL,
    event_timestamp DATETIME,
    ingested_at DATETIME,
    log_group TEXT,
    log_stream TEXT,
    message TEXT,
    resource_id TEXT,
    severity TEXT,
    updated_at DATETIME NOT NULL
);
CREATE INDEX IF NOT EXISTS index_log_events_on_event_timestamp_and_resource_id ON log_events(event_timestamp, resource_id);
CREATE INDEX IF NOT EXISTS index_log_events_on_severity_and_event_timestamp ON log_events(severity, event_timestamp);

CREATE TABLE IF NOT EXISTS resource_tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT,
    created_at DATETIME NOT NULL,
    last_synced_at DATETIME,
    region TEXT,
    resource_id TEXT,
    resource_type TEXT,
    tag_key TEXT,
    tag_value TEXT,
    updated_at DATETIME NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS index_resource_tags_on_resource_id_and_tag_key ON resource_tags(resource_id, tag_key);
CREATE INDEX IF NOT EXISTS index_resource_tags_on_tag_key_and_tag_value ON resource_tags(tag_key, tag_value);
""")

now = datetime.utcnow()

# --- Seed helpers ---
services = ["ec2", "rds", "lambda", "s3", "ecs", "elasticache", "cloudfront"]
resource_ids = {
    "ec2": ["i-0a1b2c3d4e5f", "i-1b2c3d4e5f6a", "i-2c3d4e5f6a7b"],
    "rds": ["db-prod-main", "db-prod-replica", "db-staging"],
    "lambda": ["fn-api-handler", "fn-data-pipeline", "fn-cron-cleanup"],
    "s3": ["bucket-assets-prod", "bucket-logs", "bucket-backups"],
    "ecs": ["svc-web-prod", "svc-worker-prod"],
    "elasticache": ["cache-prod-001", "cache-prod-002"],
    "cloudfront": ["dist-main-prod"],
}

# --- cost_records: 14 days of daily costs ---
for day_offset in range(14, -1, -1):
    day = now - timedelta(days=day_offset)
    period_start = day.replace(hour=0, minute=0, second=0, microsecond=0)
    period_end = period_start + timedelta(days=1)
    for svc in services:
        for rid in resource_ids[svc]:
            # Normal cost with a spike on days 2-3 for ec2
            base_cost = {"ec2": 4500, "rds": 3200, "lambda": 800, "s3": 400,
                         "ecs": 2200, "elasticache": 1500, "cloudfront": 600}[svc]
            noise = random.randint(-200, 200)
            amount = base_cost + noise

            # Inject anomaly: ec2 spike 3 days ago
            if svc == "ec2" and rid == "i-0a1b2c3d4e5f" and day_offset in (2, 3):
                amount = base_cost * 4 + random.randint(0, 500)
            # Inject anomaly: lambda spike 1 day ago
            if svc == "lambda" and rid == "fn-data-pipeline" and day_offset == 1:
                amount = base_cost * 6

            c.execute("""INSERT INTO cost_records
                (amount_cents, created_at, currency, granularity, period_end, period_start,
                 resource_id, service, tags, updated_at, usage_type)
                VALUES (?, ?, 'USD', 'daily', ?, ?, ?, ?, ?, ?, ?)""",
                (amount, now.isoformat(), period_end.isoformat(), period_start.isoformat(),
                 rid, svc, json.dumps({"env": "production"}), now.isoformat(),
                 f"{svc}-usage"))

# --- cloudwatch_metrics: hourly for 3 days ---
metric_defs = [
    ("AWS/EC2", "CPUUtilization", "%", "i-0a1b2c3d4e5f"),
    ("AWS/EC2", "NetworkIn", "Bytes", "i-0a1b2c3d4e5f"),
    ("AWS/RDS", "CPUUtilization", "%", "db-prod-main"),
    ("AWS/RDS", "FreeableMemory", "Bytes", "db-prod-main"),
    ("AWS/Lambda", "Invocations", "Count", "fn-data-pipeline"),
    ("AWS/Lambda", "Duration", "Milliseconds", "fn-data-pipeline"),
    ("AWS/Lambda", "Errors", "Count", "fn-data-pipeline"),
    ("AWS/ECS", "CPUUtilization", "%", "svc-web-prod"),
    ("AWS/ECS", "MemoryUtilization", "%", "svc-web-prod"),
]

for hour_offset in range(72, -1, -1):
    ts = now - timedelta(hours=hour_offset)
    for ns, metric, unit, rid in metric_defs:
        if metric == "CPUUtilization":
            val = random.uniform(20, 45)
            # Spike correlating with cost anomaly
            if rid == "i-0a1b2c3d4e5f" and 48 <= hour_offset <= 72:
                val = random.uniform(85, 99)
        elif metric == "NetworkIn":
            val = random.uniform(1e8, 5e8)
            if 48 <= hour_offset <= 72:
                val = random.uniform(2e9, 5e9)
        elif metric == "FreeableMemory":
            val = random.uniform(1e9, 4e9)
        elif metric == "Invocations":
            val = random.uniform(100, 500)
            if 20 <= hour_offset <= 28:
                val = random.uniform(5000, 15000)
        elif metric == "Duration":
            val = random.uniform(200, 800)
            if 20 <= hour_offset <= 28:
                val = random.uniform(5000, 30000)
        elif metric == "Errors":
            val = random.uniform(0, 5)
            if 20 <= hour_offset <= 28:
                val = random.uniform(200, 800)
        elif metric == "MemoryUtilization":
            val = random.uniform(40, 65)
        else:
            val = random.uniform(10, 50)

        c.execute("""INSERT INTO cloudwatch_metrics
            (created_at, dimensions, granularity, metric_name, namespace, resource_id,
             stat, timestamp, unit, updated_at, value)
            VALUES (?, ?, 'hourly', ?, ?, ?, 'Average', ?, ?, ?, ?)""",
            (now.isoformat(), json.dumps({"ResourceId": rid}), metric, ns, rid,
             ts.isoformat(), unit, now.isoformat(), round(val, 2)))

# --- log_events ---
log_messages = {
    "ERROR": [
        "OutOfMemoryError: Java heap space exceeded",
        "Connection timeout to database after 30s",
        "Task failed: insufficient CPU credits",
        "Lambda function timeout after 900s",
        "ECS task stopped: essential container exited with code 137 (OOMKilled)",
    ],
    "WARN": [
        "High memory usage detected: 92% utilized",
        "Slow query detected: SELECT took 15.2s",
        "Rate limit approaching: 85% of quota used",
        "Disk usage at 88% on /data volume",
    ],
    "INFO": [
        "Deployment completed successfully",
        "Auto-scaling: increased desired count from 2 to 5",
        "Backup completed for db-prod-main",
        "Cache hit ratio: 94.2%",
        "Health check passed",
    ],
}

log_resources = ["i-0a1b2c3d4e5f", "db-prod-main", "fn-data-pipeline", "svc-web-prod"]
for hour_offset in range(72, -1, -1):
    ts = now - timedelta(hours=hour_offset)
    for rid in log_resources:
        # More errors during anomaly periods
        if rid == "i-0a1b2c3d4e5f" and 48 <= hour_offset <= 72:
            severities = ["ERROR"] * 3 + ["WARN"] * 2 + ["INFO"]
        elif rid == "fn-data-pipeline" and 20 <= hour_offset <= 28:
            severities = ["ERROR"] * 4 + ["WARN"] * 2
        else:
            severities = ["INFO"] * 4 + ["WARN"]

        for sev in random.sample(severities, min(len(severities), random.randint(1, 3))):
            msg = random.choice(log_messages[sev])
            log_group = f"/aws/{rid.split('-')[0]}/{rid}"
            c.execute("""INSERT INTO log_events
                (created_at, event_timestamp, ingested_at, log_group, log_stream,
                 message, resource_id, severity, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (now.isoformat(), ts.isoformat(), ts.isoformat(),
                 log_group, f"stream-{rid}", msg, rid, sev, now.isoformat()))

# --- commits ---
commit_data = [
    {
        "sha": "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0",
        "author": "alice",
        "message": "feat: add batch processing for data pipeline",
        "committed_at": (now - timedelta(days=3, hours=2)).isoformat(),
        "repository": "LimpSword/bill-or-bob",
        "risk_score": 7,
        "ai_summary": "Adds batch processing that spawns multiple EC2 instances for parallel data processing. May significantly increase compute costs.",
        "files_changed": json.dumps(["src/pipeline/batch.py", "infra/ec2.tf", "config/scaling.yml"]),
        "concerns": json.dumps(["No cost limits on batch size", "Auto-scaling max set to 20 instances"]),
        "tags": json.dumps(["infra", "scaling", "cost-risk"]),
    },
    {
        "sha": "b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1",
        "author": "bob",
        "message": "fix: increase lambda timeout to 900s",
        "committed_at": (now - timedelta(days=1, hours=8)).isoformat(),
        "repository": "LimpSword/bill-or-bob",
        "risk_score": 5,
        "ai_summary": "Increases Lambda timeout from 300s to 900s for the data pipeline function. Could increase costs if functions run longer.",
        "files_changed": json.dumps(["infra/lambda.tf", "serverless.yml"]),
        "concerns": json.dumps(["Longer timeout means higher cost per invocation"]),
        "tags": json.dumps(["lambda", "config"]),
    },
    {
        "sha": "c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2",
        "author": "alice",
        "message": "feat: enable detailed CloudWatch logging",
        "committed_at": (now - timedelta(days=2)).isoformat(),
        "repository": "LimpSword/bill-or-bob",
        "risk_score": 4,
        "ai_summary": "Enables detailed CloudWatch logging across all services. Will increase CloudWatch costs.",
        "files_changed": json.dumps(["infra/monitoring.tf", "config/logging.yml"]),
        "concerns": json.dumps(["Verbose logging increases CloudWatch ingestion costs"]),
        "tags": json.dumps(["monitoring", "logging"]),
    },
    {
        "sha": "d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3",
        "author": "charlie",
        "message": "chore: update dependencies and runtime",
        "committed_at": (now - timedelta(days=5)).isoformat(),
        "repository": "LimpSword/bill-or-bob",
        "risk_score": 2,
        "ai_summary": "Routine dependency updates. Low risk.",
        "files_changed": json.dumps(["requirements.txt", "Dockerfile"]),
        "concerns": json.dumps([]),
        "tags": json.dumps(["maintenance"]),
    },
    {
        "sha": "e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4",
        "author": "bob",
        "message": "feat: add retry logic with exponential backoff",
        "committed_at": (now - timedelta(days=1, hours=3)).isoformat(),
        "repository": "LimpSword/bill-or-bob",
        "risk_score": 6,
        "ai_summary": "Adds retry logic to the data pipeline Lambda. Retries up to 5 times with exponential backoff. Could multiply Lambda invocations and cost.",
        "files_changed": json.dumps(["src/pipeline/handler.py", "src/pipeline/retry.py"]),
        "concerns": json.dumps(["Retries can multiply invocation count", "No circuit breaker"]),
        "tags": json.dumps(["lambda", "reliability", "cost-risk"]),
    },
]

for cm in commit_data:
    c.execute("""INSERT INTO commits
        (ai_summary, analyzed_at, author, committed_at, concerns, created_at,
         files_changed, full_diff, key_snippets, message, repository, risk_score,
         sha, tags, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (cm["ai_summary"], now.isoformat(), cm["author"], cm["committed_at"],
         cm["concerns"], now.isoformat(), cm["files_changed"],
         "diff --git a/...", json.dumps([]), cm["message"], cm["repository"],
         cm["risk_score"], cm["sha"], cm["tags"], now.isoformat()))

# --- anomalies_detected ---
anomalies = [
    {
        "title": "EC2 cost spike on i-0a1b2c3d4e5f",
        "anomaly_type": "cost_spike",
        "resource_id": "i-0a1b2c3d4e5f",
        "severity": "high",
        "status": "open",
        "expected_value": 4500,
        "actual_value": 18200,
        "deviation_pct": 304.4,
        "description": "EC2 instance i-0a1b2c3d4e5f cost spiked 4x above normal over 2 days",
        "detected_at": (now - timedelta(days=2)).isoformat(),
        "evidence": json.dumps({"days_affected": 2, "normal_avg_cents": 4500, "spike_avg_cents": 18200}),
    },
    {
        "title": "Lambda invocation surge on fn-data-pipeline",
        "anomaly_type": "usage_spike",
        "resource_id": "fn-data-pipeline",
        "severity": "critical",
        "status": "open",
        "expected_value": 300,
        "actual_value": 10000,
        "deviation_pct": 3233.3,
        "description": "Lambda function fn-data-pipeline saw 33x more invocations than normal with high error rate",
        "detected_at": (now - timedelta(days=1)).isoformat(),
        "evidence": json.dumps({"normal_invocations": 300, "spike_invocations": 10000, "error_rate_pct": 45}),
    },
]

for a in anomalies:
    c.execute("""INSERT INTO anomalies_detected
        (actual_value, anomaly_type, created_at, description, detected_at, deviation_pct,
         evidence, expected_value, resolved_at, resource_id, severity, status, title, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (a["actual_value"], a["anomaly_type"], now.isoformat(), a["description"],
         a["detected_at"], a["deviation_pct"], a["evidence"], a["expected_value"],
         None, a["resource_id"], a["severity"], a["status"], a["title"], now.isoformat()))

# --- resource_tags ---
tags_data = [
    ("i-0a1b2c3d4e5f", "ec2:instance", "us-east-1", "env", "production"),
    ("i-0a1b2c3d4e5f", "ec2:instance", "us-east-1", "team", "data-platform"),
    ("i-1b2c3d4e5f6a", "ec2:instance", "us-east-1", "env", "production"),
    ("i-1b2c3d4e5f6a", "ec2:instance", "us-east-1", "team", "backend"),
    ("db-prod-main", "rds:instance", "us-east-1", "env", "production"),
    ("db-prod-main", "rds:instance", "us-east-1", "team", "backend"),
    ("fn-data-pipeline", "lambda:function", "us-east-1", "env", "production"),
    ("fn-data-pipeline", "lambda:function", "us-east-1", "team", "data-platform"),
    ("svc-web-prod", "ecs:service", "us-east-1", "env", "production"),
    ("svc-web-prod", "ecs:service", "us-east-1", "team", "frontend"),
]

for rid, rtype, region, key, val in tags_data:
    c.execute("""INSERT OR IGNORE INTO resource_tags
        (account_id, created_at, last_synced_at, region, resource_id, resource_type,
         tag_key, tag_value, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        ("123456789012", now.isoformat(), now.isoformat(), region, rid, rtype, key, val, now.isoformat()))

conn.commit()
conn.close()
print(f"Database seeded at {DB_PATH}")
