import json
import os
import urllib.request
import boto3

codedeploy = boto3.client("codedeploy")


def _check(url, timeout=8):
    req = urllib.request.Request(url, headers={"User-Agent": "miro-smoke-hook/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = resp.read().decode("utf-8", errors="replace")
        ver = resp.headers.get("x-app-version", "")
        return resp.status, ver, body


def handler(event, context):
    deployment_id = event.get("DeploymentId")
    lifecycle_id = event.get("LifecycleEventHookExecutionId")
    test_url = os.environ["TEST_URL"].rstrip("/")

    checks = []
    ok = True
    try:
        # 1. Web health on test listener (:8080 -> green only, 0% real users)
        status, ver, body = _check(f"{test_url}/api/health")
        parsed = json.loads(body)
        passed = status == 200 and parsed.get("ok") is True and bool(ver)
        checks.append({"check": "green /api/health", "status": status, "version": ver, "ok": passed})
        if not passed:
            ok = False

        # 2. Web root SSR check
        status_root, _, _ = _check(f"{test_url}/")
        root_ok = status_root == 200
        checks.append({"check": "green /", "status": status_root, "ok": root_ok})
        if not root_ok:
            ok = False

        # 3. API readiness via ALB test listener path rule
        status_api, ver_api, body_api = _check(f"{test_url}/readyz")
        api_ok = status_api == 200 and json.loads(body_api).get("ok") is True
        checks.append({"check": "api /readyz", "status": status_api, "version": ver_api, "ok": api_ok})
        if not api_ok:
            ok = False
    except Exception as exc:
        ok = False
        checks.append({"check": "exception", "error": str(exc), "ok": False})

    result_status = "Succeeded" if ok else "Failed"
    print(json.dumps({
        "level": "info" if ok else "error",
        "event": "smoke_hook_result",
        "deploymentId": deployment_id,
        "status": result_status,
        "checks": checks,
    }))

    # Report back to CodeDeploy when invoked as a real lifecycle hook
    if deployment_id and lifecycle_id:
        codedeploy.put_lifecycle_event_hook_execution_status(
            deploymentId=deployment_id,
            lifecycleEventHookExecutionId=lifecycle_id,
            status=result_status,
        )

    return {"status": result_status, "checks": checks}
