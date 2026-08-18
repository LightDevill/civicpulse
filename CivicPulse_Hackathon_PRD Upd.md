# CivicPulse — Hackathon PRD
### AI-Powered Civic Issue Reporting & Municipal Ops Platform

**Build context: single-session hackathon build.** This must produce a real, functioning full-stack application — a genuine backend, a real database, real file uploads, real device location, real voice-to-text. Nothing here is a UI-only simulation. At the same time, this is being built by one agent (Antigravity) in one continuous session, so scope is chosen specifically for pieces that are *real* but *fast to stand up* — not the most elaborate version of each, the most functional-in-hours version.

If a feature would require provisioning that can't be done from inside the IDE in this session (manual dashboard clicking, waiting on approvals, paid API tiers, native mobile builds), it does not belong in this build. Read Section 4 (Scope) before writing any code.

---

## 1. One-line pitch

CivicPulse lets a citizen report a civic issue (pothole, garbage, water leak, etc.) via text, a real uploaded photo, real device location, and real recorded/transcribed voice — get an AI-driven triage — and see that report flow live into a municipal admin dashboard where staff act on it, with the citizen's view reflecting the update.

## 2. The ONE thing that must never break

This is the entire demo. Protect this above every other feature:

0. Citizen and admin each have a real account and log in (real auth, not a fake gate) before reaching their respective view.
1. Citizen opens the app → submits a report (text required; photo, location, and voice are real, working, not required to submit).
2. AI triage runs against the backend and returns category, priority, department, summary.
3. Citizen can edit the AI fields, then submits — this hits the real backend and writes to the real database.
4. Report appears in the Public Issue Feed (read from the DB).
5. Report appears in the Admin Dashboard priority queue (read from the DB).
6. Admin opens it, changes status/department, saves — this is a real write.
7. Citizen's view of that same report reflects the new status on next load/poll.

If Antigravity has to choose between polishing a secondary screen and protecting this loop with real read/write calls, **protect the loop.**

---

## 3. Stack decision (final — build exactly this)

- **Frontend:** React app (Vite or Next.js — Antigravity's choice, pick whichever it can scaffold fastest), TypeScript, Tailwind CSS. Layout constrained to a mobile-ratio frame (phone-in-browser), since this is a web app standing in for a future mobile app — not a React Native build in this session.
- **Backend:** **Flask (Python)**, real REST API. Use Flask over Kotlin for this session — Python's ecosystem makes the AI-triage endpoint and any future real-model swap far faster to wire up, and Antigravity can scaffold and run it without a JVM/Gradle build step eating time. Endpoints needed: create report, list reports, get report, update report (status/department/notes), upvote report, run AI triage.
- **Database + Storage + Auth: Supabase.** This is the single highest-leverage call in this stack — Supabase gives you a real managed **Postgres** database, real **file storage** (for photo uploads), real **Auth** (email/password login for both roles), and optional **realtime subscriptions** (for the citizen/admin sync requirement) all from one provisioned project, without hand-rolling infra. Flask talks to Supabase via its Postgres connection string or REST/service-role client, and verifies the Supabase-issued session token on protected routes.
- **Auth model:** every account is a row in Supabase Auth plus a `role` field (`citizen` or `admin`) in a `profiles` table. Citizens self-signup (email/password) and land on the Citizen Portal. Admin accounts are pre-seeded (2–3 fixed demo admin logins, not open self-signup, since a real municipality wouldn't let anyone register as staff) and land on the Admin Dashboard. Frontend routes are role-gated; backend endpoints for admin actions (status/department updates) check the role server-side, not just hide a button client-side.
- **Real device features (frontend, browser-native, no extra backend work required):**
  - **Location:** `navigator.geolocation` — real device/browser GPS, with a manual-entry fallback if permission is denied.
  - **Voice-to-text:** Web Speech API (`SpeechRecognition`) — real, live, on-device transcription in supported browsers (Chrome/Edge), with a clear fallback message in unsupported browsers rather than a silent failure. This is the realistic "real STT in one session" choice; a hosted Whisper/OpenAI transcription pipeline is a valid Stretch swap only if an API key is already available and adds no setup delay.
  - **Image upload:** real file picker + drag-and-drop, uploaded to a Supabase Storage bucket, with the returned public URL stored on the report row.

This stack is chosen because every piece is genuinely real and genuinely fast to bring up together in one session — Supabase in particular collapses "database + file storage + live sync" into one setup step instead of three.

---

## 4. Scope: Build / Cut / Stretch

**BUILD (must exist, must be real, this is the whole grading surface):**
- Real login/signup for both roles via Supabase Auth: citizen self-signup + login, pre-seeded admin login, role-gated routing on the frontend, role checks enforced on protected backend endpoints
- Flask backend with real endpoints for create/list/get/update/upvote report + AI triage
- Supabase Postgres as the real database backing every read/write above
- Supabase Storage for real photo uploads, URL persisted on the report
- Real geolocation via the browser API, with manual fallback
- Real voice recording + live transcription via Web Speech API, with a clear unsupported-browser fallback (not a silent break)
- AI triage: deterministic rules-based classifier is the reliable default; swap in a real Gemini/OpenAI call only if a key is already configured and doesn't cost setup time — either way the endpoint contract stays identical
- Citizen Portal: report form → AI triage review (editable) → real submit → success state
- Public Issue Feed: list from DB, filters (category/priority/status), search, real upvote write, issue detail view
- Admin Dashboard: metrics computed from real DB data, priority queue, issue detail panel with real status/department edit + save
- 4–6 seeded rows in the real database so the app isn't empty on first load
- One-page README: what it does, how to run frontend + backend, required env vars (Supabase URL/keys), how AI triage works, known limitations

**CUT (explicitly out of scope for this session — do not build):**
- Password reset flows, email verification, social login (Google/etc.) — plain email/password via Supabase Auth is enough
- Native mobile build (React Native, App/Play Store packaging)
- Push/SMS/email notification delivery — a notification preview text block is enough
- Kotlin service — Flask covers the backend surface for this build
- Formal automated test suite — a couple of quick sanity checks on the triage logic is enough if time allows; don't block the build on coverage
- Full WCAG accessibility audit — keep basic keyboard/label hygiene, skip a formal pass
- Analytics deep-dives — a lightweight metrics section on the admin overview is enough

**STRETCH (only after the full real core loop — DB, storage, location, voice — is working end-to-end):**
- Supabase Realtime subscription so citizen/admin views update live without a manual refresh
- Swap the rules-based triage for a real LLM call, if a key is already on hand
- Lightweight chart on the admin overview
- Status timeline visual on issue detail

---

## 5. Data model

Backed by a real Postgres table (`reports`) via Supabase.

```ts
type IssueCategory = "Infrastructure" | "Sanitation" | "Utilities" | "Public Safety" | "Transportation" | "Environment" | "Other";
type Priority = "Low" | "Medium" | "High" | "Critical";
type IssueStatus = "Submitted" | "Triaged" | "In Progress" | "Resolved";
type Department = "Public Works Department" | "Sanitation Bureau" | "Water Utilities" | "Electrical Services" | "Transportation Department" | "Parks and Environment" | "General Administration";

interface Profile {
  id: string;                  // matches Supabase Auth user id
  email: string;
  role: "citizen" | "admin";
  displayName?: string;
}

interface Report {
  id: string;                  // uuid, DB-generated
  reportedBy: string;          // Profile.id of the citizen who submitted it
  title: string;
  description: string;
  imageUrl?: string;           // real Supabase Storage public URL
  transcript?: string;         // real Web Speech API output
  latitude?: number;           // real navigator.geolocation
  longitude?: number;
  neighborhood: string;
  category: IssueCategory;
  priority: Priority;
  severityScore: number;       // 0-100
  department: Department;
  aiSummary: string;
  aiReasoning: string;         // one short user-facing sentence
  recommendedAction: string;
  estResponseTime: string;
  status: IssueStatus;
  createdAt: string;
  updatedAt: string;
  upvotes: number;
  fieldNotes?: string;
  notificationLog?: string[];
}
```

## 6. AI triage endpoint (Flask)

`POST /api/reports/triage` — takes description + transcript + image filename + location, returns category, priority, severity (0–100), department, a 1-sentence summary, a 1-sentence user-facing reasoning string, a recommended action, and an estimated response time.

Default implementation: keyword/rule-based classifier (pothole/road → Infrastructure; garbage/trash → Sanitation; leak/water → Utilities; streetlight/dark → Electrical Services; tree/park → Environment; urgency keywords + upvote count push priority up). Keep this logic in its own module so a real model call can replace it later without touching the route or the frontend contract. Show a short "Reading report → Estimating severity → Routing to department" progress state in the UI while the request is in flight — this can be genuinely fast since the call is real, not an artificial delay.

## 7. Screens

1. Login / Signup (single screen: citizen signup + login, plus an admin login toggle/tab using the pre-seeded admin accounts — routes by role on success)
2. Citizen Portal (landing + report form with real upload/location/voice + AI review step + real submit + success state)
3. Public Issue Feed (list from DB + filters + search + real upvote + detail view)
4. Admin Dashboard (metrics from DB + priority queue + detail panel with real edit/save)
5. Simple nav shell tying the three together, with a visible logout action; Settings can just be a "Reset demo data" action that re-seeds the DB, with confirmation

## 8. Visual system

Civic blue as primary, white/light surfaces, slate text. Priority colors: Critical = red, High = orange, Medium = yellow, Low = green. Status colors: Submitted = blue/slate, Triaged = indigo, In Progress = orange, Resolved = green. Never rely on color alone — pair every badge with a text label. Lucide icons. Rounded corners, restrained shadows, restrained transitions — operational feel, not playful.

## 9. Verification before calling it done

- Citizen signup + login works end to end; admin login works with a pre-seeded account; wrong role can't reach the other dashboard by URL guessing
- Backend running, Supabase connected, seed data actually present in the DB (not just in-memory)
- Full core loop (Section 2) walked end-to-end once, confirming each step is a real network call, not mocked state
- Real photo upload confirmed to land in Supabase Storage with a working URL
- Real geolocation permission flow tested (both allow and deny paths)
- Real voice recording + transcription tested in a supported browser, and the fallback message checked in an unsupported one
- Mobile-width and desktop-width both checked visually
- Refresh the browser — data persists because it's actually in Postgres, not localStorage
- Reset demo data works and requires confirmation

## 10. Instructions to Antigravity

1. Write a short implementation plan first (assumptions, file structure for frontend + backend, Supabase schema) — keep it brief, then start building immediately.
2. Provision the Supabase project and get the DB/storage connection wired before building UI screens against it — the real backend is the foundation, not an afterthought bolted on at the end.
3. Build the core loop (Section 2) end-to-end with real reads/writes before touching any Stretch item.
4. Do not silently fall back to mock/local-only behavior for image upload, location, or voice — if a real integration genuinely can't be completed, surface that clearly as a known limitation in the final report rather than quietly faking it.
5. Treat every Cut item in Section 4 as out of scope even if it would be a nice addition — it is intentionally excluded for this build.
6. At the end, report: what was built, the backend/DB schema actually used, how to run both frontend and backend, and any known limitations mapped back to the Cut list.

---

**Reminder:** the requirement is a real, working full-stack app — real backend, real database, real uploads, real location, real voice-to-text. The scope trimming in this document is about *which* real implementation is fastest to stand up correctly in one session (e.g. Supabase over hand-rolled infra, Web Speech API over a hosted transcription pipeline), not about faking functionality.
