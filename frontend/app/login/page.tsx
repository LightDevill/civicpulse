"use client"

// Login / Signup — single screen with a citizen signup+login form and an
// admin login tab (admin accounts are pre-seeded, no admin self-signup).

import * as React from "react"
import { useRouter } from "next/navigation"

import { api, getStoredUser, getToken, storeSession } from "@/lib/api"
import { Button, Card, ErrorText, Input, Label } from "@/components/ui/controls"
import { cn } from "@/lib/utils"

type Tab = "citizen" | "admin"
type Mode = "login" | "signup"

export default function LoginPage() {
  const router = useRouter()
  const [tab, setTab] = React.useState<Tab>("citizen")
  const [mode, setMode] = React.useState<Mode>("login")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [name, setName] = React.useState("")
  const [error, setError] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    // Already signed in? Route by role.
    const user = getStoredUser()
    if (getToken() && user) {
      router.replace(user.role === "admin" ? "/admin" : "/citizen")
    }
  }, [router])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setBusy(true)
    try {
      const result =
        tab === "citizen" && mode === "signup"
          ? await api.signup(email, password, name)
          : await api.login(email, password)
      if (tab === "admin" && result.user.role !== "admin") {
        setError("This account is not an admin account. Use the Citizen tab.")
        return
      }
      storeSession(result.token, result.user)
      router.replace(result.user.role === "admin" ? "/admin" : "/citizen")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-slate-200 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <a href="/" className="text-2xl font-bold text-slate-800 hover:text-primary">
            CivicPulse
          </a>
          <p className="text-sm text-slate-600">
            Report civic issues. Watch your city respond.
          </p>
        </div>

        <Card className="p-6">
          {/* Role tabs */}
          <div className="mb-4 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm font-medium">
            {(["citizen", "admin"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTab(t)
                  setMode("login")
                  setError("")
                }}
                className={cn(
                  "rounded-md py-1.5 capitalize",
                  tab === t ? "bg-background shadow-sm" : "text-muted-foreground",
                )}
              >
                {t}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3">
            {tab === "citizen" && mode === "signup" && (
              <div>
                <Label htmlFor="name">Display name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)}
                       placeholder="Asha Rao" autoComplete="name" />
              </div>
            )}
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email}
                     onChange={(e) => setEmail(e.target.value)}
                     placeholder={tab === "admin" ? "admin@civicpulse.gov" : "you@example.com"}
                     autoComplete="email" />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required minLength={8} value={password}
                     onChange={(e) => setPassword(e.target.value)}
                     placeholder="At least 8 characters"
                     autoComplete={mode === "signup" ? "new-password" : "current-password"} />
            </div>

            <ErrorText>{error}</ErrorText>

            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Please wait…" :
                tab === "admin" ? "Sign in as admin" :
                mode === "signup" ? "Create citizen account" : "Sign in"}
            </Button>
          </form>

          {tab === "citizen" ? (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              {mode === "login" ? "New here? " : "Already have an account? "}
              <button
                className="font-medium text-primary underline"
                onClick={() => {
                  setMode(mode === "login" ? "signup" : "login")
                  setError("")
                }}
              >
                {mode === "login" ? "Create an account" : "Sign in instead"}
              </button>
            </p>
          ) : (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Demo admin: admin@civicpulse.gov / admin1234
            </p>
          )}
        </Card>
      </div>
    </div>
  )
}
