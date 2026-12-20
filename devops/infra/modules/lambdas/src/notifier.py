import json
import os
import urllib.request


def handler(event, context):
    source = event.get("source", "manual")
    detail_type = event.get("detail-type", "Notification")
    detail = event.get("detail", {})

    summary = {
        "level": "info",
        "event": "deploy_or_alarm_notification",
        "source": source,
        "detailType": detail_type,
        "deploymentId": detail.get("deploymentId"),
        "state": detail.get("state") or (detail.get("state") or {}).get("value"),
        "application": detail.get("application"),
        "deploymentGroup": detail.get("deploymentGroup"),
        "alarmName": detail.get("alarmName"),
    }
    if isinstance(detail.get("state"), dict):
        summary["state"] = detail["state"].get("value")
        summary["reason"] = detail["state"].get("reason")

    print(json.dumps(summary))

    webhook = os.environ.get("DISCORD_WEBHOOK_URL", "").strip()
    if webhook:
        msg = (
            f"**[MiroM01]** `{detail_type}`\n"
            f"state: `{summary.get('state')}` | "
            f"deploy: `{summary.get('deploymentId') or '-'}` | "
            f"alarm: `{summary.get('alarmName') or '-'}`"
        )
        req = urllib.request.Request(
            webhook,
            data=json.dumps({"content": msg}).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": "miro-notifier/1.0"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                print(json.dumps({"level": "info", "event": "discord_sent", "httpStatus": resp.status}))
        except Exception as exc:
            print(json.dumps({"level": "error", "event": "discord_failed", "error": str(exc)}))

    return {"ok": True, "summary": summary}
