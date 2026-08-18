"""AI triage — `POST /api/reports/triage` implementation.

Contract (fixed regardless of engine): description + transcript + image +
location in; category, priority, severity 0-100, department, one-sentence
summary, one-sentence user-facing reasoning, recommended action, and an
estimated response time out.

Default engine is the deterministic keyword classifier (always works, zero
setup). If the Anthropic SDK can resolve credentials, the same contract is
served by Claude — with the photo actually looked at.
"""

from __future__ import annotations

import base64
import json
import logging
import re
from typing import Any

from . import config
from .model import CATEGORIES, CATEGORY_TO_DEPARTMENT, EST_RESPONSE

log = logging.getLogger("civicpulse.triage")

Json = dict[str, Any]


# ---------------------------------------------------------------------------
# Rules engine (default)
# ---------------------------------------------------------------------------

_KEYWORDS: list[tuple[str, list[str]]] = [
    ("Infrastructure", ["pothole", "road", "crack", "sidewalk", "footpath", "pavement",
                        "bridge", "manhole", "construction", "building", "wall", "collapse"]),
    ("Sanitation", ["garbage", "trash", "waste", "litter", "dump", "bin", "dustbin",
                    "rubbish", "smell", "stink", "debris", "sewage", "drain"]),
    ("Utilities", ["water", "leak", "pipe", "burst", "supply", "tap", "electricity",
                   "power", "outage", "streetlight", "street light", "lamp", "dark",
                   "light not working", "flickering"]),
    ("Public Safety", ["danger", "unsafe", "wire", "spark", "shock", "fire", "hazard",
                       "crime", "broken glass", "open manhole", "stray", "dog", "aggressive"]),
    ("Transportation", ["traffic", "signal", "bus", "parking", "crossing", "zebra",
                        "sign", "congestion", "divider", "signage"]),
    ("Environment", ["tree", "branch", "park", "garden", "pollution", "smoke", "burning",
                     "mosquito", "flood", "stagnant", "overgrown"]),
]

_URGENT = ["urgent", "danger", "unsafe", "injur", "accident", "child", "school", "hospital",
           "emergency", "burst", "flood", "fire", "shock", "live wire", "collapse", "bleeding"]

_MODERATE = ["blocked", "overflow", "days", "weeks", "worse", "spreading", "main road",
             "cannot", "impassable", "every day"]


def _rules_triage(description: str, transcript: str, has_image: bool,
                  upvotes: int = 0) -> Json:
    text = f"{description} {transcript}".lower()

    # Category: keyword hits, longer phrases weighted higher
    best_cat, best_score = "Other", 0.0
    for cat, words in _KEYWORDS:
        score = sum(1.0 + 0.5 * len(w.split()) for w in words if w in text)
        if score > best_score:
            best_cat, best_score = cat, score

    # Severity 0-100
    severity = 25 if best_cat == "Other" else 40
    urgent_hits = [w for w in _URGENT if w in text]
    moderate_hits = [w for w in _MODERATE if w in text]
    severity += min(40, len(urgent_hits) * 18)
    severity += min(15, len(moderate_hits) * 6)
    severity += min(10, upvotes * 2)
    if has_image:
        severity += 3
    severity = max(5, min(100, severity))

    priority = ("Critical" if severity >= 80 else
                "High" if severity >= 60 else
                "Medium" if severity >= 35 else "Low")

    department = CATEGORY_TO_DEPARTMENT[best_cat]
    reason_bits = []
    if urgent_hits:
        reason_bits.append(f"urgency signals ({', '.join(urgent_hits[:3])})")
    if best_score:
        reason_bits.append(f"{best_cat.lower()} keywords in the description")
    reasoning = ("Prioritized due to " + " and ".join(reason_bits) + "."
                 if reason_bits else "Classified from the report description.")

    action = {
        "Critical": f"Dispatch a {department} crew immediately for on-site assessment.",
        "High": f"Schedule a {department} inspection within 24 hours.",
        "Medium": f"Add to the {department} work queue for this week.",
        "Low": f"Log for routine review by {department}.",
    }[priority]

    summary_src = description.strip() or transcript.strip() or "Issue reported without description."
    summary = " ".join(summary_src.split())
    if len(summary) > 140:
        summary = summary[:137] + "..."

    return {
        "category": best_cat,
        "priority": priority,
        "severityScore": severity,
        "department": department,
        "aiSummary": summary,
        "aiReasoning": reasoning,
        "recommendedAction": action,
        "estResponseTime": EST_RESPONSE[priority],
        "engine": "rules",
    }


# ---------------------------------------------------------------------------
# Claude engine (optional)
# ---------------------------------------------------------------------------

_client = None
_client_ready: bool | None = None


def _get_client():
    global _client, _client_ready
    if _client_ready is not None:
        return _client
    if config.AI_DISABLED:
        _client_ready = False
        return None
    try:
        import anthropic
        _client = anthropic.Anthropic()
        _client_ready = True
        log.info("Claude triage enabled (model=%s)", config.MODEL)
    except Exception as exc:
        _client, _client_ready = None, False
        log.info("Claude unavailable (%s); using rules engine.", exc)
    return _client


_SCHEMA: Json = {
    "type": "object",
    "properties": {
        "category": {"type": "string", "enum": CATEGORIES},
        "severityScore": {"type": "integer"},
        "aiSummary": {"type": "string"},
        "aiReasoning": {"type": "string"},
        "recommendedAction": {"type": "string"},
    },
    "required": ["category", "severityScore", "aiSummary", "aiReasoning", "recommendedAction"],
    "additionalProperties": False,
}

_SYSTEM = f"""You triage civic complaints for a city government.
Categories: {', '.join(CATEGORIES)}.
severityScore is 0-100: 0-34 routine, 35-59 service failure affecting daily life,
60-79 risk of injury/property/health impact, 80-100 immediate danger to life.
Judge only what the report and photo actually show; never invent details.
aiSummary: one factual sentence (max ~140 chars). aiReasoning: one plain sentence a
citizen can read explaining the priority. recommendedAction: one concrete next step
for the responsible crew. Respond in English."""


def _claude_triage(client, description: str, transcript: str,
                   image_bytes: bytes | None, image_media_type: str | None,
                   location: str | None) -> Json:
    content: list[Json] = []
    if image_bytes and image_media_type:
        content.append({"type": "image", "source": {
            "type": "base64", "media_type": image_media_type,
            "data": base64.standard_b64encode(image_bytes).decode(),
        }})
    parts = [f"Report description: {description or '(none)'}"]
    if transcript:
        parts.append(f"Voice transcript: {transcript}")
    if location:
        parts.append(f"Location: {location}")
    if image_bytes:
        parts.append("A photo is attached.")
    content.append({"type": "text", "text": "\n".join(parts)})

    resp = client.messages.create(
        model=config.MODEL,
        max_tokens=config.MAX_TOKENS,
        system=[{"type": "text", "text": _SYSTEM, "cache_control": {"type": "ephemeral"}}],
        output_config={"effort": config.EFFORT,
                       "format": {"type": "json_schema", "schema": _SCHEMA}},
        messages=[{"role": "user", "content": content}],
    )
    if resp.stop_reason in ("refusal", "max_tokens"):
        raise RuntimeError(f"triage stopped: {resp.stop_reason}")
    data = json.loads(next(b.text for b in resp.content if b.type == "text"))

    severity = max(0, min(100, int(data["severityScore"])))
    priority = ("Critical" if severity >= 80 else
                "High" if severity >= 60 else
                "Medium" if severity >= 35 else "Low")
    category = data["category"] if data["category"] in CATEGORIES else "Other"
    return {
        "category": category,
        "priority": priority,
        "severityScore": severity,
        "department": CATEGORY_TO_DEPARTMENT[category],
        "aiSummary": str(data["aiSummary"])[:200],
        "aiReasoning": str(data["aiReasoning"])[:200],
        "recommendedAction": str(data["recommendedAction"])[:200],
        "estResponseTime": EST_RESPONSE[priority],
        "engine": f"claude:{resp.model}",
    }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def run_triage(*, description: str = "", transcript: str = "",
               image_bytes: bytes | None = None, image_media_type: str | None = None,
               location: str | None = None, upvotes: int = 0) -> Json:
    """Never raises — a triage failure must not block a citizen's report."""
    global _client, _client_ready
    client = _get_client()
    if client is not None:
        try:
            return _claude_triage(client, description, transcript,
                                  image_bytes, image_media_type, location)
        except Exception as exc:
            # No resolvable credentials is a permanent condition for this run —
            # stop retrying (and log-spamming) and stay on the rules engine.
            msg = str(exc).lower()
            if "authentication" in msg or "api_key" in msg or "credential" in msg:
                log.warning("Claude has no credentials; using rules engine for this session.")
                _client, _client_ready = None, False
            else:
                log.warning("Claude triage failed (%s); falling back to rules.", exc)
    return _rules_triage(description, transcript, bool(image_bytes), upvotes)


def engine_status() -> Json:
    client = _get_client()
    return {"engine": f"claude:{config.MODEL}" if client else "rules",
            "claudeAvailable": client is not None}
