// Thin fetch wrapper: bearer token from localStorage, JSON errors surfaced
// as thrown Error(message) so pages can show them directly.

import type { Metrics, Profile, Report, TriageResult } from "./types"

const TOKEN_KEY = "civicpulse.token"
const USER_KEY = "civicpulse.user"

export function getToken(): string | null {
  if (typeof window === "undefined") return null
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser(): Profile | null {
  if (typeof window === "undefined") return null
  const raw = localStorage.getItem(USER_KEY)
  try {
    return raw ? (JSON.parse(raw) as Profile) : null
  } catch {
    return null
  }
}

export function storeSession(token: string, user: Profile) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = getToken()
  if (token) headers.set("Authorization", `Bearer ${token}`)
  if (init.body && typeof init.body === "string") {
    headers.set("Content-Type", "application/json")
  }
  let res: Response
  try {
    res = await fetch(path, { ...init, headers })
  } catch {
    // fetch() itself failed — the dev server isn't reachable at all.
    throw new Error(BACKEND_DOWN)
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") clearSession()
    // Next.js proxies /api/* to Flask (see next.config.ts). When Flask isn't
    // running, the proxy itself fails and Next returns a bodyless 500/502 —
    // which reads as "login is broken" rather than "the backend is not up".
    // Translate that into something a teammate can actually act on.
    if ((res.status === 500 || res.status === 502 || res.status === 504) && !data.error) {
      throw new Error(BACKEND_DOWN)
    }
    throw new Error(data.error ?? `Request failed (${res.status})`)
  }
  return data as T
}

export const BACKEND_DOWN =
  "Can't reach the CivicPulse API. The Flask backend isn't running — " +
  "start it with: cd backend && python app.py (it should listen on port 5001)."

// ---- auth ----------------------------------------------------------------

export const api = {
  signup: (email: string, password: string, displayName: string) =>
    request<{ token: string; user: Profile }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password, displayName }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: Profile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  me: () => request<{ user: Profile }>("/api/auth/me"),

  // ---- reports -----------------------------------------------------------

  triage: (payload: {
    description: string
    transcript?: string
    neighborhood?: string
    latitude?: number
    longitude?: number
  }) =>
    request<TriageResult>("/api/reports/triage", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createReport: (payload: Partial<Report>) =>
    request<Report>("/api/reports", { method: "POST", body: JSON.stringify(payload) }),

  listReports: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request<{ reports: Report[] }>(`/api/reports${qs ? `?${qs}` : ""}`)
  },

  getReport: (id: string) => request<Report>(`/api/reports/${id}`),

  updateReport: (id: string, fields: Partial<Report>) =>
    request<Report>(`/api/reports/${id}`, { method: "PATCH", body: JSON.stringify(fields) }),

  upvote: (id: string) => request<Report>(`/api/reports/${id}/upvote`, { method: "POST" }),

  uploadImage: async (file: File): Promise<string> => {
    const form = new FormData()
    form.append("file", file)
    const { url } = await request<{ url: string }>("/api/uploads", {
      method: "POST",
      body: form,
    })
    return url
  },

  metrics: () => request<Metrics>("/api/metrics"),

  resetDemo: () =>
    request<{ ok: boolean; seeded: number }>("/api/admin/reset-demo", { method: "POST" }),
}
