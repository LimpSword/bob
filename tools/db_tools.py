"""Tools for querying cloud data — via Rails API, with SQLite fallback."""

import os
import re
import sqlite3
import json
import httpx
from langchain_core.tools import tool
from dotenv import load_dotenv

load_dotenv()

RAILS_URL = os.getenv("RAILS_URL", "http://localhost:3000")
DB_PATH = os.getenv("DB_PATH", "./storage/development.sqlite3")


def _parse_time_range(time_range: str) -> int:
    """Parse a time range string like '7d', '2w', '1m' into days. Defaults to 7."""
    match = re.match(r"^(\d+)\s*(d|w|m)$", time_range.strip().lower())
    if not match:
        return 7
    value, unit = int(match.group(1)), match.group(2)
    if unit == "w":
        return value * 7
    if unit == "m":
        return value * 30
    return value


def _api_get(path: str, params: dict) -> list[dict]:
    try:
        resp = httpx.get(f"{RAILS_URL}/api/{path}", params=params, timeout=5)
        resp.raise_for_status()
        return resp.json()
    except (httpx.ConnectError, httpx.HTTPError):
        return None  # fallback to SQL


def _sql_query(sql: str, params: tuple = ()) -> list[dict]:
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    rows = conn.execute(sql, params).fetchall()
    result = [dict(r) for r in rows]
    conn.close()
    return result


@tool
def list_resources() -> str:
    """List all monitored AWS resources with available metrics and analysis hints.

    Returns:
        JSON list of resources with resource_id, resource_type, metrics_available, cost_summary, and watch_for hints.
    """
    data = _api_get("resources", {})
    if data is not None:
        return json.dumps(data, default=str)
    # Fallback: just list distinct resource_ids from cloudwatch_metrics
    return json.dumps(_sql_query("SELECT DISTINCT resource_id FROM cloudwatch_metrics LIMIT 50"), default=str)


@tool
def query_cloud_metrics(service: str = "", time_range: str = "7d") -> str:
    """Query CloudWatch metrics.

    Args:
        service: AWS service filter (e.g. 'EC2', 'RDS', 'Lambda'). Empty = all.
        time_range: How far back to look. Examples: '1d', '7d', '30d'.

    Returns:
        JSON list of metric records.
    """
    days = _parse_time_range(time_range)
    api_params = {"days": days}
    if service:
        api_params["namespace"] = service
    data = _api_get("metrics", api_params)
    if data is not None:
        return json.dumps(data, default=str)

    conditions = [f"timestamp >= datetime('now', '-{days} days')"]
    params = []
    if service:
        conditions.append("namespace LIKE ?")
        params.append(f"%{service}%")
    sql = f"SELECT * FROM cloudwatch_metrics WHERE {' AND '.join(conditions)} ORDER BY timestamp DESC LIMIT 200"
    return json.dumps(_sql_query(sql, tuple(params)), default=str)


@tool
def query_costs(service: str = "", time_range: str = "7d") -> str:
    """Query cost records.

    Args:
        service: Service name filter (e.g. 'ec2', 'rds', 'lambda'). Empty = all.
        time_range: How far back to look. Examples: '1d', '7d', '30d'.

    Returns:
        JSON list of cost records.
    """
    days = _parse_time_range(time_range)
    api_params = {"days": days}
    if service:
        api_params["service"] = service
    data = _api_get("costs", api_params)
    if data is not None:
        return json.dumps(data, default=str)

    conditions = [f"period_start >= datetime('now', '-{days} days')"]
    params = []
    if service:
        conditions.append("service LIKE ?")
        params.append(f"%{service}%")
    sql = f"SELECT * FROM cost_records WHERE {' AND '.join(conditions)} ORDER BY period_start DESC LIMIT 200"
    return json.dumps(_sql_query(sql, tuple(params)), default=str)


@tool
def query_logs(service: str = "", level: str = "", time_range: str = "7d") -> str:
    """Query application log events.

    Args:
        service: Resource ID or partial match. Empty = all.
        level: Severity filter (ERROR, WARN, INFO). Empty = all.
        time_range: How far back. Examples: '1d', '7d'.

    Returns:
        JSON list of log events.
    """
    days = _parse_time_range(time_range)
    api_params = {"days": days}
    if service:
        api_params["resource_id"] = service
    if level:
        api_params["severity"] = level
    data = _api_get("logs", api_params)
    if data is not None:
        return json.dumps(data, default=str)

    conditions = [f"event_timestamp >= datetime('now', '-{days} days')"]
    params = []
    if service:
        conditions.append("resource_id LIKE ?")
        params.append(f"%{service}%")
    if level:
        conditions.append("severity = ?")
        params.append(level.upper())
    sql = f"SELECT * FROM log_events WHERE {' AND '.join(conditions)} ORDER BY event_timestamp DESC LIMIT 200"
    return json.dumps(_sql_query(sql, tuple(params)), default=str)


@tool
def query_github_activity(repo: str = "", days: int = 7) -> str:
    """Query GitHub commits and activity.

    Args:
        repo: Repository name filter. Empty = all.
        days: How many days back to look.

    Returns:
        JSON list of commits with risk scores and AI summaries.
    """
    api_params = {"days": days}
    if repo:
        api_params["repo"] = repo
    data = _api_get("commits", api_params)
    if data is not None:
        return json.dumps(data, default=str)

    conditions = [f"committed_at >= datetime('now', '-{days} days')"]
    params = []
    if repo:
        conditions.append("repository LIKE ?")
        params.append(f"%{repo}%")
    sql = f"SELECT * FROM commits WHERE {' AND '.join(conditions)} ORDER BY committed_at DESC LIMIT 50"
    return json.dumps(_sql_query(sql, tuple(params)), default=str)


@tool
def run_custom_query(sql: str) -> str:
    """Run a read-only SQL query on the cloud database.

    Tables and columns:
    - cost_records: id, amount_cents, currency, granularity, period_end, period_start, resource_id, service, tags, usage_type
    - cloudwatch_metrics: id, dimensions, granularity, metric_name, namespace, resource_id, stat, timestamp, unit, value
    - log_events: id, event_timestamp, ingested_at, log_group, log_stream, message, resource_id, severity
    - commits: id, ai_summary, analyzed_at, author, committed_at, concerns, files_changed, full_diff, key_snippets, message, repository, risk_score, sha, tags
    - anomalies_detected: id, actual_value, anomaly_type, description, detected_at, deviation_pct, evidence, expected_value, resolved_at, resource_id, severity, status, title
    - resource_tags: id, account_id, last_synced_at, region, resource_id, resource_type, tag_key, tag_value

    Args:
        sql: A SELECT SQL query. Only read operations allowed.

    Returns:
        JSON list of results.
    """
    # Only allow a single SELECT statement — strip trailing semicolons and reject multi-statements
    cleaned = sql.strip().rstrip(";").strip()
    if not cleaned.upper().startswith("SELECT") or ";" in cleaned:
        return json.dumps({"error": "Only a single SELECT query is allowed"})
    try:
        return json.dumps(_sql_query(cleaned), default=str)
    except Exception as e:
        return json.dumps({"error": str(e)})


@tool
def query_resource_tags(resource_id: str = "", tag_key: str = "") -> str:
    """Query resource tags (team, environment, cost center, etc.).

    Args:
        resource_id: Filter by resource ID (partial match). Empty = all.
        tag_key: Filter by tag key (e.g. 'Environment', 'Team'). Empty = all.

    Returns:
        JSON list of resource tag records.
    """
    api_params = {}
    if resource_id:
        api_params["resource_id"] = resource_id
    if tag_key:
        api_params["tag_key"] = tag_key
    data = _api_get("resource_tags", api_params)
    if data is not None:
        return json.dumps(data, default=str)

    conditions = ["1=1"]
    params = []
    if resource_id:
        conditions.append("resource_id LIKE ?")
        params.append(f"%{resource_id}%")
    if tag_key:
        conditions.append("tag_key = ?")
        params.append(tag_key)
    sql = f"SELECT * FROM resource_tags WHERE {' AND '.join(conditions)} ORDER BY last_synced_at DESC LIMIT 200"
    return json.dumps(_sql_query(sql, tuple(params)), default=str)


@tool
def query_anomalies(status: str = "", severity: str = "", time_range: str = "7d") -> str:
    """Query detected anomalies.

    Args:
        status: Filter by status ('open' or 'resolved'). Empty = all.
        severity: Filter by severity ('critical', 'high', 'medium', 'low'). Empty = all.
        time_range: How far back to look. Examples: '1d', '7d', '30d'.

    Returns:
        JSON list of anomaly records.
    """
    days = _parse_time_range(time_range)
    api_params = {"days": days}
    if status:
        api_params["status"] = status
    if severity:
        api_params["severity"] = severity
    data = _api_get("anomalies", api_params)
    if data is not None:
        return json.dumps(data, default=str)

    conditions = [f"detected_at >= datetime('now', '-{days} days')"]
    params = []
    if status:
        if status.lower() == "open":
            conditions.append("resolved_at IS NULL")
        elif status.lower() == "resolved":
            conditions.append("resolved_at IS NOT NULL")
    if severity:
        conditions.append("severity = ?")
        params.append(severity.lower())
    sql = f"SELECT * FROM anomalies_detected WHERE {' AND '.join(conditions)} ORDER BY detected_at DESC LIMIT 200"
    return json.dumps(_sql_query(sql, tuple(params)), default=str)


@tool
def mark_anomaly_resolved(anomaly_id: int) -> str:
    """Mark an anomaly as resolved after a fix has been applied (e.g. PR created).

    Args:
        anomaly_id: The ID of the anomaly to mark as resolved.

    Returns:
        JSON response confirming the update, or error.
    """
    try:
        resp = httpx.patch(f"{RAILS_URL}/api/anomalies/{anomaly_id}/resolve", timeout=5)
        resp.raise_for_status()
        return json.dumps(resp.json(), default=str)
    except (httpx.ConnectError, httpx.HTTPError):
        # SQLite fallback — direct UPDATE
        try:
            conn = sqlite3.connect(DB_PATH)
            conn.execute(
                "UPDATE anomalies_detected SET status = 'resolved', resolved_at = datetime('now') WHERE id = ?",
                (anomaly_id,),
            )
            conn.commit()
            conn.close()
            return json.dumps({"status": "resolved", "id": anomaly_id})
        except Exception as e:
            return json.dumps({"error": str(e)})


@tool
def create_pull_request(title: str, body: str = "", file_changes: str = "[]") -> str:
    """Create a GitHub pull request with file changes via the Rails backend.

    IMPORTANT: file_changes MUST contain at least one file change — empty arrays will be rejected.

    Args:
        title: PR title.
        body: PR description/body.
        file_changes: JSON string — a non-empty array of objects, each with "path" and "content" keys.
            Example: '[{"path": "config/autoscaling.yml", "content": "min_instances: 2\\nmax_instances: 10"}]'

    Returns:
        JSON response with PR URL, or error.
    """
    try:
        changes = json.loads(file_changes) if isinstance(file_changes, str) else file_changes
    except json.JSONDecodeError:
        return json.dumps({"error": "file_changes must be valid JSON"})

    if not changes:
        return json.dumps({"error": "file_changes must contain at least one file change with 'path' and 'content'"})

    for i, change in enumerate(changes):
        if not isinstance(change, dict) or "path" not in change or "content" not in change:
            return json.dumps({"error": f"file_changes[{i}] must have 'path' and 'content' keys"})

    try:
        resp = httpx.post(
            f"{RAILS_URL}/github/pull_requests",
            json={"title": title, "body": body, "file_changes": changes},
            timeout=15,
        )
        if resp.status_code >= 400:
            try:
                error_body = resp.json()
            except Exception:
                error_body = {"error": resp.text}
            return json.dumps(error_body)
        return json.dumps(resp.json(), default=str)
    except httpx.ConnectError as e:
        return json.dumps({"error": f"Failed to connect to Rails backend: {str(e)}"})
