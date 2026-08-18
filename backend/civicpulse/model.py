"""Domain vocabulary — mirrors the PRD's TypeScript types exactly.

The frontend and backend share this contract; keep the literals in sync with
frontend/lib/types.ts.
"""

from __future__ import annotations

CATEGORIES = [
    "Infrastructure",
    "Sanitation",
    "Utilities",
    "Public Safety",
    "Transportation",
    "Environment",
    "Other",
]

PRIORITIES = ["Low", "Medium", "High", "Critical"]

STATUSES = ["Submitted", "Triaged", "In Progress", "Resolved"]

DEPARTMENTS = [
    "Public Works Department",
    "Sanitation Bureau",
    "Water Utilities",
    "Electrical Services",
    "Transportation Department",
    "Parks and Environment",
    "General Administration",
]

CATEGORY_TO_DEPARTMENT = {
    "Infrastructure": "Public Works Department",
    "Sanitation": "Sanitation Bureau",
    "Utilities": "Water Utilities",
    "Public Safety": "Electrical Services",
    "Transportation": "Transportation Department",
    "Environment": "Parks and Environment",
    "Other": "General Administration",
}

# Estimated response time shown to the citizen, by priority.
EST_RESPONSE = {
    "Critical": "within 4 hours",
    "High": "within 24 hours",
    "Medium": "within 3 days",
    "Low": "within 7 days",
}
