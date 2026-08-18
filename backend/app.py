"""CivicPulse Flask backend.

Run:  python app.py            (from backend/, listens on :5001)

Auth model: bearer session tokens. Citizens self-signup; admin accounts are
pre-seeded. Admin-only endpoints check the role server-side.
"""

from __future__ import annotations

import logging
from functools import wraps

from flask import Flask, g, jsonify, request, send_from_directory
from flask_cors import CORS

from civicpulse import config
from civicpulse.model import CATEGORIES, DEPARTMENTS, PRIORITIES, STATUSES
from civicpulse.store import get_store
from civicpulse.triage import engine_status, run_triage
from civicpulse.email_notify import send_report_confirmation

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
log = logging.getLogger("civicpulse")

app = Flask(__name__)
CORS(app)  # the Next.js dev server proxies, but allow direct calls too
config.ensure_dirs()


# ---------------------------------------------------------------------------
# Auth helpers
# ---------------------------------------------------------------------------

def _bearer_token() -> str | None:
    auth = request.headers.get("Authorization", "")
    return auth[7:].strip() if auth.startswith("Bearer ") else None


def require_auth(role: str | None = None):
    """Decorator: resolve the session, optionally require a role."""
    def outer(fn):
        @wraps(fn)
        def inner(*args, **kwargs):
            token = _bearer_token()
            user = get_store().resolve_session(token) if token else None
            if user is None:
                return jsonify({"error": "Not signed in."}), 401
            if role and user["role"] != role:
                return jsonify({"error": f"This action requires the {role} role."}), 403
            g.user = user
            g.token = token
            return fn(*args, **kwargs)
        return inner
    return outer


# ---------------------------------------------------------------------------
# Health / meta
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return jsonify({
        "ok": True,
        "store": "supabase" if config.USE_SUPABASE else "sqlite",
        "ai": engine_status(),
        "reports": get_store().count_reports(),
    })


@app.get("/api/meta")
def meta():
    return jsonify({
        "categories": CATEGORIES,
        "priorities": PRIORITIES,
        "statuses": STATUSES,
        "departments": DEPARTMENTS,
    })


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

@app.post("/api/auth/signup")
def signup():
    body = request.get_json(silent=True) or {}
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    name = (body.get("displayName") or "").strip() or email.split("@")[0]
    if "@" not in email or len(password) < 8:
        return jsonify({"error": "Valid email and a password of at least 8 characters required."}), 400
    store = get_store()
    try:
        # Self-signup is citizen-only; admin accounts are seeded server-side.
        user = store.create_user(email, password, "citizen", name)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 409
    token = store.create_session(user["id"])
    return jsonify({"token": token, "user": user}), 201


@app.post("/api/auth/login")
def login():
    body = request.get_json(silent=True) or {}
    store = get_store()
    user = store.verify_login(body.get("email") or "", body.get("password") or "")
    if user is None:
        return jsonify({"error": "Invalid email or password."}), 401
    token = store.create_session(user["id"])
    return jsonify({"token": token, "user": user})


@app.post("/api/auth/logout")
@require_auth()
def logout():
    get_store().delete_session(g.token)
    return jsonify({"ok": True})


@app.get("/api/auth/me")
@require_auth()
def me():
    return jsonify({"user": g.user})


# ---------------------------------------------------------------------------
# Uploads
# ---------------------------------------------------------------------------

@app.post("/api/uploads")
@require_auth()
def upload_image():
    file = request.files.get("file")
    if file is None:
        return jsonify({"error": "No file provided (multipart field name: file)."}), 400
    mimetype = file.mimetype or ""
    ext = config.ALLOWED_IMAGE_TYPES.get(mimetype)
    if ext is None:
        return jsonify({"error": f"Unsupported image type {mimetype}."}), 415
    data = file.read()
    if len(data) > config.MAX_IMAGE_BYTES:
        return jsonify({"error": "Image exceeds the 8 MB limit."}), 413
    url = get_store().save_image(data, ext)
    return jsonify({"url": url}), 201


@app.get("/uploads/<path:name>")
def serve_upload(name: str):
    return send_from_directory(config.UPLOAD_DIR, name)


# ---------------------------------------------------------------------------
# Triage
# ---------------------------------------------------------------------------

@app.post("/api/reports/triage")
@require_auth()
def triage_endpoint():
    body = request.get_json(silent=True) or {}
    lat, lng = body.get("latitude"), body.get("longitude")
    location = body.get("neighborhood") or (
        f"{lat:.5f}, {lng:.5f}" if isinstance(lat, (int, float)) and isinstance(lng, (int, float))
        else None
    )
    result = run_triage(
        description=body.get("description") or "",
        transcript=body.get("transcript") or "",
        location=location,
    )
    return jsonify(result)


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------

_CREATE_REQUIRED = ("title", "description", "category", "priority", "department")


@app.post("/api/reports")
@require_auth()
def create_report():
    body = request.get_json(silent=True) or {}
    missing = [f for f in _CREATE_REQUIRED if not body.get(f)]
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400
    if body["category"] not in CATEGORIES or body["priority"] not in PRIORITIES \
            or body["department"] not in DEPARTMENTS:
        return jsonify({"error": "Invalid category, priority, or department value."}), 400

    report = {
        "reportedBy": g.user["id"],
        "title": str(body["title"])[:150],
        "description": str(body["description"])[:4000],
        "imageUrl": body.get("imageUrl"),
        "transcript": body.get("transcript"),
        "latitude": body.get("latitude"),
        "longitude": body.get("longitude"),
        "neighborhood": str(body.get("neighborhood") or "")[:120],
        "category": body["category"],
        "priority": body["priority"],
        "severityScore": max(0, min(100, int(body.get("severityScore") or 0))),
        "department": body["department"],
        "aiSummary": str(body.get("aiSummary") or "")[:300],
        "aiReasoning": str(body.get("aiReasoning") or "")[:300],
        "recommendedAction": str(body.get("recommendedAction") or "")[:300],
        "estResponseTime": str(body.get("estResponseTime") or "")[:60],
        "status": "Submitted",
        "notificationLog": [f"Report received and routed to {body['department']}."],
    }
    created = get_store().insert_report(report)
    # Send a confirmation email to the citizen (fire-and-forget, never blocks).
    send_report_confirmation(
        citizen_email=g.user.get("email", ""),
        citizen_name=g.user.get("displayName") or g.user.get("email", "Citizen"),
        report=created,
    )
    return jsonify(created), 201


@app.get("/api/reports")
@require_auth()
def list_reports():
    filters = {
        k: request.args.get(k)
        for k in ("status", "category", "priority", "department", "search", "sort")
        if request.args.get(k)
    }
    if request.args.get("mine") == "1":
        filters["reportedBy"] = g.user["id"]
    filters["limit"] = min(500, int(request.args.get("limit", 200)))
    return jsonify({"reports": get_store().list_reports(filters)})


@app.get("/api/reports/<report_id>")
@require_auth()
def get_report(report_id: str):
    report = get_store().get_report(report_id)
    if report is None:
        return jsonify({"error": "Report not found."}), 404
    return jsonify(report)


@app.patch("/api/reports/<report_id>")
@require_auth(role="admin")
def update_report(report_id: str):
    """Admin-only: status / department / field notes. Role enforced server-side."""
    body = request.get_json(silent=True) or {}
    fields = {}
    if "status" in body:
        if body["status"] not in STATUSES:
            return jsonify({"error": f"Invalid status. Allowed: {', '.join(STATUSES)}"}), 400
        fields["status"] = body["status"]
    if "department" in body:
        if body["department"] not in DEPARTMENTS:
            return jsonify({"error": "Invalid department."}), 400
        fields["department"] = body["department"]
    if "priority" in body:
        if body["priority"] not in PRIORITIES:
            return jsonify({"error": "Invalid priority."}), 400
        fields["priority"] = body["priority"]
    if "fieldNotes" in body:
        fields["fieldNotes"] = str(body["fieldNotes"])[:2000]
    if not fields:
        return jsonify({"error": "Nothing to update."}), 400

    store = get_store()
    current = store.get_report(report_id)
    if current is None:
        return jsonify({"error": "Report not found."}), 404

    # Append a human-readable line to the notification log for each change.
    notif = list(current.get("notificationLog") or [])
    if "status" in fields and fields["status"] != current["status"]:
        notif.append(f"Status updated to {fields['status']} by {g.user['displayName'] or 'admin'}.")
    if "department" in fields and fields["department"] != current["department"]:
        notif.append(f"Reassigned to {fields['department']}.")
    fields["notificationLog"] = notif

    updated = store.update_report(report_id, fields)
    return jsonify(updated)


@app.post("/api/reports/<report_id>/upvote")
@require_auth()
def upvote(report_id: str):
    updated = get_store().upvote_report(report_id)
    if updated is None:
        return jsonify({"error": "Report not found."}), 404
    return jsonify(updated)


# ---------------------------------------------------------------------------
# Admin metrics + demo reset
# ---------------------------------------------------------------------------

@app.get("/api/metrics")
@require_auth(role="admin")
def metrics():
    reports = get_store().list_reports({"limit": 500})
    by = lambda key: {}  # noqa: E731 — replaced below
    def tally(key: str) -> dict[str, int]:
        out: dict[str, int] = {}
        for r in reports:
            out[r[key]] = out.get(r[key], 0) + 1
        return out
    open_n = sum(1 for r in reports if r["status"] != "Resolved")
    return jsonify({
        "total": len(reports),
        "open": open_n,
        "resolved": len(reports) - open_n,
        "critical": sum(1 for r in reports if r["priority"] == "Critical"),
        "byStatus": tally("status"),
        "byCategory": tally("category"),
        "byPriority": tally("priority"),
        "byDepartment": tally("department"),
    })


@app.post("/api/admin/reset-demo")
@require_auth(role="admin")
def reset_demo():
    store = get_store()
    store.reset_reports()
    from seed import seed_reports  # local import: seed.py sits beside app.py
    n = seed_reports(store)
    return jsonify({"ok": True, "seeded": n})


# ---------------------------------------------------------------------------

def bootstrap() -> None:
    """Seed admin accounts and demo data on first run."""
    store = get_store()
    for email, password, name in config.ADMIN_ACCOUNTS:
        try:
            store.create_user(email, password, "admin", name)
            log.info("Seeded admin account %s", email)
        except ValueError:
            pass  # already exists
    if store.count_reports() == 0:
        from seed import seed_reports
        n = seed_reports(store)
        log.info("Seeded %d demo reports", n)


bootstrap()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=config.PORT, debug=False)
