"""CivicPulse backend configuration.

Everything env-overridable. The data layer is swappable: with SUPABASE_URL +
SUPABASE_SERVICE_ROLE_KEY set, the Supabase driver activates; otherwise the
local SQLite + filesystem driver runs — a real database and real file writes,
just self-hosted.
"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = Path(os.getenv("CIVIC_DATA_DIR", BASE_DIR / "data"))
UPLOAD_DIR = DATA_DIR / "uploads"
DB_PATH = Path(os.getenv("CIVIC_DB_PATH", DATA_DIR / "civicpulse.db"))

PORT = int(os.getenv("CIVIC_PORT", "5001"))
SECRET_KEY = os.getenv("CIVIC_SECRET_KEY", "dev-only-change-me")
TOKEN_TTL_HOURS = int(os.getenv("CIVIC_TOKEN_TTL_HOURS", "24"))

# Supabase (optional — activates the Supabase driver when both are present)
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
USE_SUPABASE = bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)

# AI triage. Claude is used when the Anthropic SDK can resolve credentials
# (API key, auth token, or an `ant auth login` profile); otherwise the
# deterministic rules classifier serves the identical endpoint contract.
AI_DISABLED = os.getenv("CIVIC_DISABLE_AI", "").lower() in {"1", "true", "yes"}
MODEL = os.getenv("CIVIC_MODEL", "claude-opus-5")
EFFORT = os.getenv("CIVIC_EFFORT", "low")
MAX_TOKENS = int(os.getenv("CIVIC_MAX_TOKENS", "1500"))

MAX_IMAGE_BYTES = int(os.getenv("CIVIC_MAX_IMAGE_BYTES", str(8 * 1024 * 1024)))
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}

# Pre-seeded admin accounts (PRD: admins do not self-signup).
ADMIN_ACCOUNTS = [
    ("admin@civicpulse.gov", os.getenv("CIVIC_ADMIN_PASSWORD", "admin1234"), "Demo Admin"),
    ("ops@civicpulse.gov", os.getenv("CIVIC_ADMIN_PASSWORD", "admin1234"), "Ops Supervisor"),
]


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
