"use client"

// App shell: phone-in-browser frame, role-gated access, bottom nav, logout.

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  IconClipboardList,
  IconLayoutDashboard,
  IconLogout,
  IconPlus,
} from "@tabler/icons-react"

import { api, clearSession, getStoredUser, getToken } from "@/lib/api"
import type { Profile } from "@/lib/types"
import { cn } from "@/lib/utils"

export function useSession(requiredRole?: "citizen" | "admin") {
  const router = useRouter()
  const [user, setUser] = React.useState<Profile | null>(null)
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    const stored = getStoredUser()
    if (!getToken() || !stored) {
      router.replace("/login")
      return
    }
    // Verify server-side — an expired token or a URL-guessed role bounces here.
    api
      .me()
      .then(({ user }) => {
        if (requiredRole && user.role !== requiredRole) {
          router.replace(user.role === "admin" ? "/admin" : "/citizen")
          return
        }
        setUser(user)
        setReady(true)
      })
      .catch(() => {
        clearSession()
        router.replace("/login")
      })
  }, [requiredRole, router])

  return { user, ready }
}

export function Shell({
  user,
  title,
  children,
  wide = false,
}: {
  user: Profile
  title: string
  children: React.ReactNode
  wide?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()

  const logout = async () => {
    try {
      await api.logout()
    } catch {
      // token may already be dead; clearing locally is what matters
    }
    clearSession()
    router.replace("/")
  }

  const tabs =
    user.role === "admin"
      ? [
          { href: "/admin", label: "Dashboard", icon: IconLayoutDashboard },
          { href: "/feed", label: "Feed", icon: IconClipboardList },
        ]
      : [
          { href: "/citizen", label: "Report", icon: IconPlus },
          { href: "/feed", label: "Feed", icon: IconClipboardList },
        ]

  return (
    <div className="flex min-h-svh justify-center bg-slate-200 sm:py-6">
      <div
        className={cn(
          "relative flex w-full flex-col overflow-hidden bg-background sm:rounded-3xl sm:border sm:shadow-xl",
          wide ? "sm:max-w-3xl" : "sm:max-w-md",
        )}
      >
        <header className="flex items-center justify-between border-b bg-primary px-4 py-3 text-primary-foreground">
          <div>
            <p className="text-[11px] tracking-wide uppercase opacity-80">CivicPulse</p>
            <h1 className="text-base leading-tight font-semibold">{title}</h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs opacity-90 sm:block">
              {user.displayName || user.email}
            </span>
            <button
              onClick={logout}
              aria-label="Log out"
              className="rounded-md p-1.5 hover:bg-white/15"
            >
              <IconLogout size={18} />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 pb-20">{children}</main>

        <nav className="absolute inset-x-0 bottom-0 flex border-t bg-card">
          {tabs.map(({ href, label, icon: Icon }) => (
            <button
              key={href}
              onClick={() => router.push(href)}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
                pathname.startsWith(href) ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  )
}

export function LoadingScreen() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-slate-200">
      <p className="text-sm text-muted-foreground">Loading…</p>
    </div>
  )
}
