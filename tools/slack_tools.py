"""Slack notification tool."""

import os
import json
import httpx
from langchain_core.tools import tool
from dotenv import load_dotenv

load_dotenv()

SLACK_WEBHOOK = os.getenv("SLACK_WEBHOOK_URL", "")

SEVERITY_EMOJI = {
    "critical": ":rotating_light:",
    "high": ":warning:",
    "medium": ":large_blue_circle:",
    "low": ":white_check_mark:",
}


@tool
def send_slack_alert(title: str, message: str, severity: str = "high") -> str:
    """Send an alert to the team's Slack channel.

    Use this when you detect a critical or high severity anomaly,
    or when you have an important recommendation that needs immediate attention.

    Args:
        title: Short alert title (e.g. 'EC2 Cost Spike Detected')
        message: Alert details with context (resource IDs, numbers, recommendations)
        severity: One of 'critical', 'high', 'medium', 'low'

    Returns:
        Confirmation that the alert was sent.
    """
    if not SLACK_WEBHOOK:
        return "Slack webhook not configured"

    emoji = SEVERITY_EMOJI.get(severity, ":bell:")
    blocks = [
        {
            "type": "header",
            "text": {"type": "plain_text", "text": f"{emoji} {title}"}
        },
        {
            "type": "section",
            "text": {"type": "mrkdwn", "text": message}
        },
        {
            "type": "context",
            "elements": [
                {"type": "mrkdwn", "text": f"*Severity:* {severity} | *Source:* Bill or Bob Agent"}
            ]
        }
    ]

    try:
        resp = httpx.post(SLACK_WEBHOOK, json={"blocks": blocks}, timeout=10)
        if resp.status_code == 200:
            return f"Slack alert sent: {title}"
        return f"Slack error: {resp.status_code} {resp.text}"
    except Exception as e:
        return f"Slack error: {e}"
