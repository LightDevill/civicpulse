"use client"

// Admin Dashboard: metrics from real DB data + priority queue + detail panel
// with real status/department/priority edit and save. Admin-only (role
// enforced both here and server-side).

import * as React from "react"
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconChecks,
  IconClipboardList,
  IconRefresh,
} from "@tabler/icons-react"

import { api } from "@/lib/api"
import {
  DEPARTMENTS,
  PRIORITIES,
  STATUSES,
  type Metrics,
  type Report,
} from "@/lib/types"
import { LoadingScreen, Shell, useSession } from "@/components/shell"
import { IssueMap } from "@/components/issue-map"
import { ReportCard } from "@/components/report-card"
import { ReportDetail } from "@/components/report-detail"
import { Button, Card, ErrorText, Label, Select, Textarea } from "@/components/ui/controls"

export default function AdminPage() {
  const { user, ready } = useSession("admin")
  const [metrics, setMetrics] = React.useState<Metrics | null>(null)
  const [reports, setReports] = React.useState<Report[]>([])
  const [selected, setSelected] = React.useState<Report | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [statusFilter, setStatusFilter] = React.useState("")

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const [m, list] = await Promise.all([
        api.metrics(),
        api.listReports({ sort: "severity", ...(statusFilter ? { status: statusFilter } : {}) }),
      ])
      setMetrics(m)
      setReports(list.reports)
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  React.useEffect(() => {
    if (ready) load()
  }, [ready, load])

  const onSaved = (updated: Report) => {
    setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
    setSelected(updated)
    api.metrics().then(setMetrics).catch(() => {})
  }

  if (!ready || !user) return <LoadingScreen />

  if (selected) {
    return (
      <Shell user={user} title="Manage issue" wide>
        <Button variant="ghost" className="mb-3 px-2" onClick={() => setSelected(null)}>
          <IconArrowLeft size={16} /> Back to queue
        </Button>
        <ReportDetail report={selected}>
          <AdminEditBlock report={selected} onSaved={onSaved} />
        </ReportDetail>
      </Shell>
    )
  }

  return (
    <Shell user={user} title="Municipal dashboard" wide>
      <div className="space-y-4">
        {/* Metrics */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric icon={IconClipboardList} label="Open" value={metrics?.open ?? "–"} tone="blue" />
          <Metric icon={IconAlertTriangle} label="Critical" value={metrics?.critical ?? "–"} tone="red" />
          <Metric icon={IconChecks} label="Resolved" value={metrics?.resolved ?? "–"} tone="green" />
          <Metric icon={IconClipboardList} label="Total" value={metrics?.total ?? "–"} tone="slate" />
        </div>

        {/* Geographic distribution of incoming reports */}
        <IssueMap reports={reports} onOpen={setSelected} />

        {metrics && <CategoryBars metrics={metrics} />}

        {/* Queue */}
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Priority queue</h2>
          <div className="flex items-center gap-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-auto py-1 text-xs">
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </Select>
            <Button variant="outline" className="px-2 py-1" onClick={load} aria-label="Refresh">
              <IconRefresh size={16} />
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : reports.length === 0 ? (
          <Card className="py-8 text-center text-sm text-muted-foreground">Queue is clear.</Card>
        ) : (
          <div className="space-y-2">
            {reports.map((r) => (
              <ReportCard key={r.id} report={r} onOpen={() => setSelected(r)} />
            ))}
          </div>
        )}

        <ResetDemo onDone={load} />
      </div>
    </Shell>
  )
}

function Metric({
  icon: Icon, label, value, tone,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>
  label: string
  value: number | string
  tone: "blue" | "red" | "green" | "slate"
}) {
  const tones = {
    blue: "text-primary", red: "text-red-600", green: "text-green-600", slate: "text-slate-600",
  }[tone]
  return (
    <Card className="p-3">
      <Icon size={18} className={tones} />
      <p className="mt-1 text-2xl font-bold">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </Card>
  )
}

function CategoryBars({ metrics }: { metrics: Metrics }) {
  const entries = Object.entries(metrics.byCategory).sort((a, b) => b[1] - a[1])
  const max = Math.max(1, ...entries.map(([, n]) => n))
  return (
    <Card className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">Issues by category</p>
      {entries.map(([cat, n]) => (
        <div key={cat} className="flex items-center gap-2 text-xs">
          <span className="w-28 flex-none truncate">{cat}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(n / max) * 100}%` }} />
          </div>
          <span className="w-5 text-right font-medium">{n}</span>
        </div>
      ))}
    </Card>
  )
}

function AdminEditBlock({
  report, onSaved,
}: {
  report: Report
  onSaved: (r: Report) => void
}) {
  const [status, setStatus] = React.useState(report.status)
  const [department, setDepartment] = React.useState(report.department)
  const [priority, setPriority] = React.useState(report.priority)
  const [notes, setNotes] = React.useState(report.fieldNotes ?? "")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")
  const [saved, setSaved] = React.useState(false)

  const dirty =
    status !== report.status || department !== report.department ||
    priority !== report.priority || notes !== (report.fieldNotes ?? "")

  const save = async () => {
    setBusy(true)
    setError("")
    setSaved(false)
    try {
      const updated = await api.updateReport(report.id, {
        status, department, priority, fieldNotes: notes,
      })
      onSaved(updated)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="space-y-3 border-primary/30">
      <p className="text-sm font-semibold">Update issue</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>Status</Label>
          <Select value={status} onChange={(e) => setStatus(e.target.value as Report["status"])}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </div>
        <div>
          <Label>Priority</Label>
          <Select value={priority} onChange={(e) => setPriority(e.target.value as Report["priority"])}>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </Select>
        </div>
      </div>
      <div>
        <Label>Department</Label>
        <Select value={department} onChange={(e) => setDepartment(e.target.value as Report["department"])}>
          {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
        </Select>
      </div>
      <div>
        <Label>Field notes</Label>
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)}
                  placeholder="What the crew found / did." />
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex items-center gap-2">
        <Button onClick={save} disabled={busy || !dirty}>
          {busy ? "Saving…" : "Save changes"}
        </Button>
        {saved && !dirty && <span className="text-xs text-green-700">✓ Saved</span>}
      </div>
    </Card>
  )
}

function ResetDemo({ onDone }: { onDone: () => void }) {
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const reset = async () => {
    setBusy(true)
    try {
      await api.resetDemo()
      setConfirming(false)
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mt-4">
      <p className="text-xs font-medium text-muted-foreground">Settings</p>
      {confirming ? (
        <div className="mt-2 flex items-center gap-2">
          <p className="flex-1 text-xs">Delete all reports and re-seed demo data?</p>
          <Button variant="ghost" className="px-3 py-1" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
          <Button variant="danger" className="px-3 py-1" onClick={reset} disabled={busy}>
            {busy ? "Resetting…" : "Reset"}
          </Button>
        </div>
      ) : (
        <Button variant="outline" className="mt-2" onClick={() => setConfirming(true)}>
          <IconRefresh size={16} /> Reset demo data
        </Button>
      )}
    </Card>
  )
}
