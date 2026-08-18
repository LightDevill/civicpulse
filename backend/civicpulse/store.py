"""Swappable data layer.

One interface, two drivers:

- `SqliteStore` — local SQLite + filesystem uploads + PBKDF2 password auth.
  Runs with zero provisioning; this is what the demo uses.
- `SupabaseStore` — same interface against Supabase Postgres/Storage/Auth via
  its REST (PostgREST) API. Activates automatically when SUPABASE_URL and
  SUPABASE_SERVICE_ROLE_KEY are set in backend/.env.

The Flask routes only ever import `get_store()`; swapping backends is a config
change, not a code change.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import sqlite3
import threading
import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any

from . import config

Json = dict[str, Any]


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# ---------------------------------------------------------------------------
# Interface
# ---------------------------------------------------------------------------

class Store(ABC):
    """Persistence + auth + file storage behind one seam."""

    # -- auth ---------------------------------------------------------------
    @abstractmethod
    def create_user(self, email: str, password: str, role: str, display_name: str) -> Json: ...

    @abstractmethod
    def verify_login(self, email: str, password: str) -> Json | None: ...

    @abstractmethod
    def get_user(self, user_id: str) -> Json | None: ...

    # -- sessions -----------------------------------------------------------
    @abstractmethod
    def create_session(self, user_id: str) -> str: ...

    @abstractmethod
    def resolve_session(self, token: str) -> Json | None: ...

    @abstractmethod
    def delete_session(self, token: str) -> None: ...

    # -- reports ------------------------------------------------------------
    @abstractmethod
    def insert_report(self, report: Json) -> Json: ...

    @abstractmethod
    def get_report(self, report_id: str) -> Json | None: ...

    @abstractmethod
    def list_reports(self, filters: Json) -> list[Json]: ...

    @abstractmethod
    def update_report(self, report_id: str, fields: Json) -> Json | None: ...

    @abstractmethod
    def upvote_report(self, report_id: str) -> Json | None: ...

    @abstractmethod
    def count_reports(self) -> int: ...

    @abstractmethod
    def reset_reports(self) -> None: ...

    # -- files --------------------------------------------------------------
    @abstractmethod
    def save_image(self, data: bytes, ext: str) -> str:
        """Persist an uploaded image; return the URL to store on the report."""


# ---------------------------------------------------------------------------
# SQLite driver
# ---------------------------------------------------------------------------

_SCHEMA = """
PRAGMA journal_mode=WAL;

CREATE TABLE IF NOT EXISTS profiles (
    id            TEXT PRIMARY KEY,
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    salt          TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('citizen','admin')),
    display_name  TEXT,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
    id                 TEXT PRIMARY KEY,
    reported_by        TEXT NOT NULL,
    title              TEXT NOT NULL,
    description        TEXT NOT NULL,
    image_url          TEXT,
    transcript         TEXT,
    latitude           REAL,
    longitude          REAL,
    neighborhood       TEXT NOT NULL DEFAULT '',
    category           TEXT NOT NULL,
    priority           TEXT NOT NULL,
    severity_score     INTEGER NOT NULL DEFAULT 0,
    department         TEXT NOT NULL,
    ai_summary         TEXT NOT NULL DEFAULT '',
    ai_reasoning       TEXT NOT NULL DEFAULT '',
    recommended_action TEXT NOT NULL DEFAULT '',
    est_response_time  TEXT NOT NULL DEFAULT '',
    status             TEXT NOT NULL DEFAULT 'Submitted',
    created_at         TEXT NOT NULL,
    updated_at         TEXT NOT NULL,
    upvotes            INTEGER NOT NULL DEFAULT 0,
    field_notes        TEXT,
    notification_log   TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX IF NOT EXISTS idx_reports_status   ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category);
CREATE INDEX IF NOT EXISTS idx_reports_created  ON reports(created_at);
"""

# snake_case column -> camelCase API field (the PRD contract is camelCase)
_FIELD_MAP = {
    "id": "id",
    "reported_by": "reportedBy",
    "title": "title",
    "description": "description",
    "image_url": "imageUrl",
    "transcript": "transcript",
    "latitude": "latitude",
    "longitude": "longitude",
    "neighborhood": "neighborhood",
    "category": "category",
    "priority": "priority",
    "severity_score": "severityScore",
    "department": "department",
    "ai_summary": "aiSummary",
    "ai_reasoning": "aiReasoning",
    "recommended_action": "recommendedAction",
    "est_response_time": "estResponseTime",
    "status": "status",
    "created_at": "createdAt",
    "updated_at": "updatedAt",
    "upvotes": "upvotes",
    "field_notes": "fieldNotes",
    "notification_log": "notificationLog",
}
_REVERSE_MAP = {v: k for k, v in _FIELD_MAP.items()}


def _row_to_report(row: sqlite3.Row) -> Json:
    out: Json = {}
    for col, key in _FIELD_MAP.items():
        val = row[col]
        if col == "notification_log":
            try:
                val = json.loads(val or "[]")
            except json.JSONDecodeError:
                val = []
        out[key] = val
    return out


class SqliteStore(Store):
    def __init__(self) -> None:
        self._local = threading.local()
        config.ensure_dirs()
        conn = self._conn()
        conn.executescript(_SCHEMA)
        conn.commit()

    def _conn(self) -> sqlite3.Connection:
        conn = getattr(self._local, "conn", None)
        if conn is None:
            conn = sqlite3.connect(config.DB_PATH, timeout=30.0, check_same_thread=False, isolation_level=None)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA busy_timeout=30000")
            conn.execute("PRAGMA foreign_keys=ON")
            self._local.conn = conn
        return conn

    # -- auth ---------------------------------------------------------------

    @staticmethod
    def _hash(password: str, salt: str) -> str:
        return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000).hex()

    def create_user(self, email: str, password: str, role: str, display_name: str) -> Json:
        email = email.strip().lower()
        salt = secrets.token_hex(16)
        user_id = str(uuid.uuid4())
        conn = self._conn()
        try:
            conn.execute(
                "INSERT INTO profiles (id,email,password_hash,salt,role,display_name,created_at)"
                " VALUES (?,?,?,?,?,?,?)",
                (user_id, email, self._hash(password, salt), salt, role, display_name, utcnow()),
            )
            conn.commit()
        except sqlite3.IntegrityError as exc:
            raise ValueError("An account with this email already exists.") from exc
        return {"id": user_id, "email": email, "role": role, "displayName": display_name}

    def verify_login(self, email: str, password: str) -> Json | None:
        row = self._conn().execute(
            "SELECT * FROM profiles WHERE email = ?", (email.strip().lower(),)
        ).fetchone()
        if row is None:
            return None
        if not hmac.compare_digest(self._hash(password, row["salt"]), row["password_hash"]):
            return None
        return {"id": row["id"], "email": row["email"], "role": row["role"],
                "displayName": row["display_name"]}

    def get_user(self, user_id: str) -> Json | None:
        row = self._conn().execute("SELECT * FROM profiles WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            return None
        return {"id": row["id"], "email": row["email"], "role": row["role"],
                "displayName": row["display_name"]}

    # -- sessions -----------------------------------------------------------

    def create_session(self, user_id: str) -> str:
        token = secrets.token_urlsafe(32)
        conn = self._conn()
        conn.execute("INSERT INTO sessions (token,user_id,created_at) VALUES (?,?,?)",
                     (token, user_id, utcnow()))
        conn.commit()
        return token

    def resolve_session(self, token: str) -> Json | None:
        row = self._conn().execute(
            "SELECT s.created_at, p.id, p.email, p.role, p.display_name"
            " FROM sessions s JOIN profiles p ON p.id = s.user_id WHERE s.token = ?",
            (token,),
        ).fetchone()
        if row is None:
            return None
        created = datetime.fromisoformat(row["created_at"])
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        age_h = (datetime.now(timezone.utc) - created).total_seconds() / 3600
        if age_h > config.TOKEN_TTL_HOURS:
            self.delete_session(token)
            return None
        return {"id": row["id"], "email": row["email"], "role": row["role"],
                "displayName": row["display_name"]}

    def delete_session(self, token: str) -> None:
        conn = self._conn()
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
        conn.commit()

    # -- reports ------------------------------------------------------------

    def insert_report(self, report: Json) -> Json:
        report = dict(report)
        report.setdefault("id", str(uuid.uuid4()))
        report.setdefault("createdAt", utcnow())
        report.setdefault("updatedAt", report["createdAt"])
        report.setdefault("upvotes", 0)
        report.setdefault("notificationLog", [])

        cols, vals = [], []
        for key, val in report.items():
            col = _REVERSE_MAP.get(key)
            if col is None:
                continue
            if col == "notification_log":
                val = json.dumps(val)
            cols.append(col)
            vals.append(val)
        conn = self._conn()
        conn.execute(
            f"INSERT INTO reports ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", vals
        )
        conn.commit()
        return self.get_report(report["id"])  # type: ignore[return-value]

    def get_report(self, report_id: str) -> Json | None:
        row = self._conn().execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        return _row_to_report(row) if row else None

    def list_reports(self, filters: Json) -> list[Json]:
        clauses, params = [], []
        for api_key in ("status", "category", "priority", "department"):
            if filters.get(api_key):
                clauses.append(f"{_REVERSE_MAP[api_key]} = ?")
                params.append(filters[api_key])
        if filters.get("reportedBy"):
            clauses.append("reported_by = ?")
            params.append(filters["reportedBy"])
        if filters.get("search"):
            like = f"%{filters['search']}%"
            clauses.append("(title LIKE ? OR description LIKE ? OR neighborhood LIKE ?)")
            params.extend([like, like, like])
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        order = "upvotes DESC, created_at DESC" if filters.get("sort") == "upvotes" \
            else "severity_score DESC, created_at DESC" if filters.get("sort") == "severity" \
            else "created_at DESC"
        rows = self._conn().execute(
            f"SELECT * FROM reports {where} ORDER BY {order} LIMIT ?",
            (*params, int(filters.get("limit", 200))),
        ).fetchall()
        return [_row_to_report(r) for r in rows]

    def update_report(self, report_id: str, fields: Json) -> Json | None:
        sets, vals = [], []
        for key, val in fields.items():
            col = _REVERSE_MAP.get(key)
            if col is None or col in ("id", "created_at"):
                continue
            if col == "notification_log":
                val = json.dumps(val)
            sets.append(f"{col} = ?")
            vals.append(val)
        if not sets:
            return self.get_report(report_id)
        sets.append("updated_at = ?")
        vals.append(utcnow())
        conn = self._conn()
        cur = conn.execute(f"UPDATE reports SET {', '.join(sets)} WHERE id = ?", (*vals, report_id))
        conn.commit()
        if cur.rowcount == 0:
            return None
        return self.get_report(report_id)

    def upvote_report(self, report_id: str) -> Json | None:
        conn = self._conn()
        cur = conn.execute(
            "UPDATE reports SET upvotes = upvotes + 1, updated_at = ? WHERE id = ?",
            (utcnow(), report_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            return None
        return self.get_report(report_id)

    def count_reports(self) -> int:
        return int(self._conn().execute("SELECT COUNT(*) FROM reports").fetchone()[0])

    def reset_reports(self) -> None:
        conn = self._conn()
        conn.execute("DELETE FROM reports")
        conn.commit()

    # -- files --------------------------------------------------------------

    def save_image(self, data: bytes, ext: str) -> str:
        config.ensure_dirs()
        name = f"{uuid.uuid4().hex}{ext}"
        (config.UPLOAD_DIR / name).write_bytes(data)
        # Served by Flask at /uploads/<name>; the frontend proxies /uploads to
        # the backend, so a relative URL works in both places.
        return f"/uploads/{name}"


# ---------------------------------------------------------------------------
# Supabase driver
# ---------------------------------------------------------------------------

class SupabaseStore(Store):
    """Supabase Postgres (PostgREST) + Storage + Auth admin API.

    Expects a `profiles` table (id uuid pk, email text, role text, display_name
    text) and a `reports` table matching the SQLite schema above (snake_case
    columns), plus a public storage bucket named `report-images`. SQL to create
    them is in backend/supabase_schema.sql.
    """

    BUCKET = "report-images"

    def __init__(self) -> None:
        import httpx

        self.base = config.SUPABASE_URL.rstrip("/")
        self.http = httpx.Client(
            headers={
                "apikey": config.SUPABASE_SERVICE_ROLE_KEY,
                "Authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}",
            },
            timeout=20.0,
        )

    # -- auth (Supabase GoTrue admin API) ------------------------------------

    def create_user(self, email: str, password: str, role: str, display_name: str) -> Json:
        r = self.http.post(
            f"{self.base}/auth/v1/admin/users",
            json={"email": email, "password": password, "email_confirm": True},
        )
        if r.status_code >= 400:
            err = r.json()
            raise ValueError(err.get("message") or err.get("msg") or "Signup failed.")
        user_id = r.json()["id"]
        import httpx
        try:
            self.http.post(
                f"{self.base}/rest/v1/profiles",
                json={"id": user_id, "email": email, "role": role, "display_name": display_name},
            ).raise_for_status()
        except httpx.HTTPStatusError as e:
            if e.response.status_code == 409:
                pass  # Profile already exists (e.g. via DB trigger), which is fine.
            else:
                raise
        return {"id": user_id, "email": email, "role": role, "displayName": display_name}

    def verify_login(self, email: str, password: str) -> Json | None:
        r = self.http.post(
            f"{self.base}/auth/v1/token?grant_type=password",
            json={"email": email, "password": password},
        )
        if r.status_code >= 400:
            return None
        user_id = r.json()["user"]["id"]
        return self.get_user(user_id)

    def get_user(self, user_id: str) -> Json | None:
        r = self.http.get(f"{self.base}/rest/v1/profiles", params={"id": f"eq.{user_id}"})
        rows = r.json() if r.status_code < 400 else []
        if not rows:
            return None
        p = rows[0]
        return {"id": p["id"], "email": p["email"], "role": p["role"],
                "displayName": p.get("display_name")}

    # -- sessions: keep our own lightweight token table ----------------------

    def create_session(self, user_id: str) -> str:
        token = secrets.token_urlsafe(32)
        self.http.post(f"{self.base}/rest/v1/sessions",
                       json={"token": token, "user_id": user_id, "created_at": utcnow()}
                       ).raise_for_status()
        return token

    def resolve_session(self, token: str) -> Json | None:
        r = self.http.get(f"{self.base}/rest/v1/sessions", params={"token": f"eq.{token}"})
        rows = r.json() if r.status_code < 400 else []
        if not rows:
            return None
        return self.get_user(rows[0]["user_id"])

    def delete_session(self, token: str) -> None:
        self.http.delete(f"{self.base}/rest/v1/sessions", params={"token": f"eq.{token}"})

    # -- reports -------------------------------------------------------------

    @staticmethod
    def _to_row(report: Json) -> Json:
        return {_REVERSE_MAP[k]: v for k, v in report.items() if k in _REVERSE_MAP}

    @staticmethod
    def _to_api(row: Json) -> Json:
        return {_FIELD_MAP[k]: v for k, v in row.items() if k in _FIELD_MAP}

    def insert_report(self, report: Json) -> Json:
        report = dict(report)
        report.setdefault("id", str(uuid.uuid4()))
        report.setdefault("createdAt", utcnow())
        report.setdefault("updatedAt", report["createdAt"])
        r = self.http.post(
            f"{self.base}/rest/v1/reports",
            headers={"Prefer": "return=representation"},
            json=self._to_row(report),
        )
        if r.status_code >= 400:
            import logging
            logging.getLogger("civicpulse").error("Supabase insert_report error: %s", r.text)
        r.raise_for_status()
        return self._to_api(r.json()[0])

    def get_report(self, report_id: str) -> Json | None:
        r = self.http.get(f"{self.base}/rest/v1/reports", params={"id": f"eq.{report_id}"})
        rows = r.json() if r.status_code < 400 else []
        return self._to_api(rows[0]) if rows else None

    def list_reports(self, filters: Json) -> list[Json]:
        params: dict[str, str] = {"limit": str(filters.get("limit", 200))}
        for api_key in ("status", "category", "priority", "department"):
            if filters.get(api_key):
                params[_REVERSE_MAP[api_key]] = f"eq.{filters[api_key]}"
        if filters.get("reportedBy"):
            params["reported_by"] = f"eq.{filters['reportedBy']}"
        if filters.get("search"):
            like = f"*{filters['search']}*"
            params["or"] = f"(title.ilike.{like},description.ilike.{like},neighborhood.ilike.{like})"
        params["order"] = {"upvotes": "upvotes.desc", "severity": "severity_score.desc"}.get(
            filters.get("sort", ""), "created_at.desc")
        r = self.http.get(f"{self.base}/rest/v1/reports", params=params)
        r.raise_for_status()
        return [self._to_api(row) for row in r.json()]

    def update_report(self, report_id: str, fields: Json) -> Json | None:
        row = self._to_row(fields)
        row.pop("id", None)
        row["updated_at"] = utcnow()
        r = self.http.patch(
            f"{self.base}/rest/v1/reports",
            params={"id": f"eq.{report_id}"},
            headers={"Prefer": "return=representation"},
            json=row,
        )
        rows = r.json() if r.status_code < 400 else []
        return self._to_api(rows[0]) if rows else None

    def upvote_report(self, report_id: str) -> Json | None:
        current = self.get_report(report_id)
        if current is None:
            return None
        return self.update_report(report_id, {"upvotes": int(current.get("upvotes", 0)) + 1})

    def count_reports(self) -> int:
        r = self.http.head(f"{self.base}/rest/v1/reports",
                           headers={"Prefer": "count=exact"})
        rng = r.headers.get("content-range", "0-0/0")
        return int(rng.rsplit("/", 1)[-1] or 0)

    def reset_reports(self) -> None:
        self.http.delete(f"{self.base}/rest/v1/reports",
                         params={"id": "not.is.null"})

    # -- files ---------------------------------------------------------------

    def save_image(self, data: bytes, ext: str) -> str:
        name = f"{uuid.uuid4().hex}{ext}"
        r = self.http.post(
            f"{self.base}/storage/v1/object/{self.BUCKET}/{name}",
            content=data,
            headers={"Content-Type": "application/octet-stream"},
        )
        r.raise_for_status()
        return f"{self.base}/storage/v1/object/public/{self.BUCKET}/{name}"


# ---------------------------------------------------------------------------

_store: Store | None = None


def get_store() -> Store:
    global _store
    if _store is None:
        _store = SupabaseStore() if config.USE_SUPABASE else SqliteStore()
    return _store
