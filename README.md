# CivicPulse

**AI-powered civic issue reporting & municipal operations platform.**

A citizen reports a civic problem (pothole, garbage, water leak, broken street
light, …) with text, a real photo, real device location, and real recorded/
transcribed voice. AI triage classifies the issue, scores its severity, and
routes it to the right department. The report flows live into a municipal admin
dashboard where staff act on it — and the citizen's view reflects every update.

---

## What it does

- **Two real roles, real auth.** Citizens self-sign-up; admin accounts are
  pre-seeded. Bearer-token sessions, passwords hashed with PBKDF2. Role is
  enforced **server-side** on every admin action, not just hidden in the UI.
- **Report an issue** with text (required), a real uploaded **photo**, real
  browser **geolocation** (with manual fallback), and real **voice-to-text**
  via the Web Speech API (with a clear unsupported-browser message).
- **AI triage** returns category, priority, a 0–100 severity score, department,
  a one-line summary, a plain-language reasoning sentence, a recommended action,
  and an estimated response time. The citizen can **edit any field** before
  submitting.
- **Public issue feed** — list from the DB, filter by category / priority /
  status, search, upvote, and open a detail view with a status timeline.
- **Admin dashboard** — live metrics, a priority queue sorted by severity, and a
  detail panel to change status / department / priority and add field notes,
  all real writes. Plus a confirm-gated **Reset demo data**.
- **Duplicate awareness & upvotes** raise an issue's priority as more residents
  report or confirm it.

## Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 16 (App Router) · TypeScript · Tailwind v4, in a mobile-ratio frame |
| Backend | Flask (Python) REST API |
| Database + storage + auth | **Swappable**: local SQLite + filesystem (default) **or** Supabase Postgres / Storage / Auth |
| AI triage | Deterministic rules classifier by default; **Claude** (multimodal, structured JSON) when credentials are present — same endpoint contract either way |
| Device features | `navigator.geolocation`, Web Speech API, real file upload — all browser-native |

The uploaded UI components (`ThreeDMarquee`, `MacbookScroll`, `FloatingNav`,
`Timeline`) are integrated into the marketing landing page at `/`.

---

## Run it

### Quick start

**Windows (PowerShell):**
```powershell
./run.ps1 -Install
```

**macOS / Linux / Git Bash:**
```bash
./run.sh install
```

Then open **http://localhost:3000**.

- Frontend: http://localhost:3000 (open this — it proxies `/api` to the backend)
- Backend: http://127.0.0.1:5001

**Demo admin login:** `admin@civicpulse.gov` / `admin1234`
(citizens create their own accounts from the login screen).

### Manual start

```bash
# backend
cd backend
python -m pip install -r requirements.txt
python app.py            # http://127.0.0.1:5001

# frontend (second terminal)
cd frontend
npm install
npm run dev              # http://localhost:3000
```

Prerequisites: Python 3.10+ and Node.js 18+.

---

## Data layer: SQLite now, Supabase when you want it

By default the backend uses **SQLite + local file storage** — a real database
and real file writes, zero provisioning. Data lives in `backend/data/`.

To switch the entire app to **Supabase** with no code change:

1. In the Supabase SQL editor, run [`backend/supabase_schema.sql`](backend/supabase_schema.sql).
2. Create a **public** Storage bucket named `report-images`.
3. Put your keys in `backend/.env` (see [`backend/.env.example`](backend/.env.example)):
   ```
   SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=YOUR-SERVICE-ROLE-KEY
   ```
4. Restart the backend — it now reads/writes Supabase Postgres, Storage, and Auth.

> The tables must be created via the SQL editor (step 1): the service-role key
> can run data operations but not schema DDL. This is the one manual Supabase
> setup step.

`backend/.env` is git-ignored — **never commit your service-role key.**

---

## AI triage: rules now, Claude when configured

`POST /api/reports/triage` has a fixed contract. The default engine is a
deterministic keyword classifier (always works, no setup, explainable). If the
Anthropic SDK can resolve credentials, the same endpoint runs on **Claude**
instead — reading the photo and returning structured JSON via
`output_config.format`. Enable it by putting a key in `backend/.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
CIVIC_MODEL=claude-opus-5
```

Force the rules engine anytime with `CIVIC_DISABLE_AI=1`.

---

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/signup` | – | Citizen self-signup |
| POST | `/api/auth/login` | – | Login (citizen or admin) |
| POST | `/api/auth/logout` | user | End session |
| GET | `/api/auth/me` | user | Current profile |
| POST | `/api/uploads` | user | Upload a photo |
| POST | `/api/reports/triage` | user | Run AI triage |
| POST | `/api/reports` | user | Create a report |
| GET | `/api/reports` | user | List / filter / search (`?status=&category=&priority=&search=&sort=&mine=1`) |
| GET | `/api/reports/:id` | user | One report |
| PATCH | `/api/reports/:id` | **admin** | Update status / department / priority / notes |
| POST | `/api/reports/:id/upvote` | user | Upvote |
| GET | `/api/metrics` | **admin** | Dashboard metrics |
| POST | `/api/admin/reset-demo` | **admin** | Wipe + re-seed demo data |

---

## Project layout

```
civicsense/
├── run.ps1 / run.sh              # launchers
├── backend/
│   ├── app.py                    # Flask routes
│   ├── seed.py                   # demo data
│   ├── supabase_schema.sql       # run in Supabase SQL editor to enable Supabase
│   ├── .env.example
│   └── civicpulse/
│       ├── config.py  model.py   # config + domain vocabulary
│       ├── store.py              # swappable SQLite / Supabase data layer
│       └── triage.py             # rules + Claude triage (same contract)
├── frontend/
│   ├── app/                      # /, /login, /citizen, /feed, /admin
│   ├── components/               # shell, badges, report card/detail
│   │   └── ui/                   # uploaded: 3d-marquee, macbook-scroll, floating-navbar, timeline
│   └── lib/                      # api client, types, showcase art
└── UI Components/                # original uploaded component packs (reference)
```

---

## Known limitations

Mapped to intentional scope decisions:

- **Supabase tables need one manual SQL paste** to activate — the service-role
  key can't run DDL. SQLite runs everything in the meantime.
- **Voice-to-text** uses the Web Speech API — best in Chrome / Edge; other
  browsers show a fallback message and text entry still works.
- **Notifications** are a preview text log on each report, not real SMS/email
  delivery (out of scope).
- **AI triage** ships with the rules engine as the reliable default; Claude is a
  drop-in upgrade behind a key, not required to run.
- No password reset / email verification / social login — plain email+password
  by design.
