"""Seed demo reports so the app is not empty on first load (PRD: 4-6 rows)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from civicpulse.store import Store
from civicpulse.triage import run_triage


def _ago(hours: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat(timespec="seconds")


_SEEDS = [
    {
        "title": "Deep pothole on Elm Avenue near the school crossing",
        "description": "There is a deep pothole on Elm Avenue right before the school "
                       "zebra crossing. Two scooters have already skidded this week and "
                       "children cross here every morning. It gets worse after rain.",
        "neighborhood": "Elm Avenue, Ward 4",
        "latitude": 19.0728, "longitude": 72.8826,
        "status": "In Progress", "upvotes": 14, "hours_ago": 52,
        "fieldNotes": "Crew inspected on site; cold-mix patch scheduled.",
    },
    {
        "title": "Garbage not collected for five days on Rosewood Lane",
        "description": "The community bins on Rosewood Lane are overflowing and garbage "
                       "has not been collected for five days. The smell is spreading and "
                       "stray dogs are tearing the bags open.",
        "neighborhood": "Rosewood Lane, Ward 2",
        "latitude": 19.0801, "longitude": 72.8701,
        "status": "Triaged", "upvotes": 9, "hours_ago": 30,
    },
    {
        "title": "Street light out for two weeks near Central Park gate",
        "description": "The street light at the north gate of Central Park has been out "
                       "for two weeks. The whole stretch is completely dark after 7pm and "
                       "feels unsafe for people walking home.",
        "neighborhood": "Central Park North Gate",
        "latitude": 19.0779, "longitude": 72.8910,
        "status": "Submitted", "upvotes": 6, "hours_ago": 16,
    },
    {
        "title": "Water pipe burst flooding Station Road",
        "description": "A water main has burst on Station Road and clean water has been "
                       "gushing out since early morning. The road is flooding and water "
                       "pressure in nearby buildings has dropped.",
        "neighborhood": "Station Road, Ward 1",
        "latitude": 19.0692, "longitude": 72.8755,
        "status": "In Progress", "upvotes": 21, "hours_ago": 7,
        "fieldNotes": "Valve isolation done; repair crew on site.",
    },
    {
        "title": "Fallen tree branch blocking the cycle lane",
        "description": "A large branch came down in last night's wind and is blocking the "
                       "cycle lane on Lakeview Drive. Cyclists are swerving into car traffic "
                       "to get around it.",
        "neighborhood": "Lakeview Drive",
        "latitude": 19.0845, "longitude": 72.8802,
        "status": "Resolved", "upvotes": 4, "hours_ago": 96,
        "fieldNotes": "Branch cleared and removed 8/16.",
    },
    {
        "title": "Traffic signal stuck on red at Market Square junction",
        "description": "The traffic signal at Market Square junction has been stuck on red "
                       "in all directions since yesterday evening, causing long jams and "
                       "risky manual crossing during rush hour.",
        "neighborhood": "Market Square",
        "latitude": 19.0755, "longitude": 72.8688,
        "status": "Submitted", "upvotes": 11, "hours_ago": 3,
    },
]


def seed_reports(store: Store, reporter_id: str = "seed-demo") -> int:
    n = 0
    for spec in _SEEDS:
        triage = run_triage(description=spec["description"],
                            location=spec["neighborhood"], upvotes=spec["upvotes"])
        created = _ago(spec["hours_ago"])
        store.insert_report({
            "reportedBy": reporter_id,
            "title": spec["title"],
            "description": spec["description"],
            "neighborhood": spec["neighborhood"],
            "latitude": spec["latitude"],
            "longitude": spec["longitude"],
            "category": triage["category"],
            "priority": triage["priority"],
            "severityScore": triage["severityScore"],
            "department": triage["department"],
            "aiSummary": triage["aiSummary"],
            "aiReasoning": triage["aiReasoning"],
            "recommendedAction": triage["recommendedAction"],
            "estResponseTime": triage["estResponseTime"],
            "status": spec["status"],
            "upvotes": spec["upvotes"],
            "fieldNotes": spec.get("fieldNotes"),
            "createdAt": created,
            "updatedAt": created,
            "notificationLog": [f"Report received and routed to {triage['department']}."],
        })
        n += 1
    return n
