"use client"

// Public Issue Feed: list from DB + filters (category/priority/status) +
// search + real upvote + detail view. Available to both roles.

import * as React from "react"
import { IconArrowLeft, IconSearch } from "@tabler/icons-react"

import { api } from "@/lib/api"
import { CATEGORIES, PRIORITIES, STATUSES, type Report } from "@/lib/types"
import { LoadingScreen, Shell, useSession } from "@/components/shell"
import { ReportCard } from "@/components/report-card"
import { ReportDetail } from "@/components/report-detail"
import { Button, Card, Input, Select } from "@/components/ui/controls"

export default function FeedPage() {
  const { user, ready } = useSession()
  const [reports, setReports] = React.useState<Report[]>([])
  const [loading, setLoading] = React.useState(true)
  const [selected, setSelected] = React.useState<Report | null>(null)

  const [search, setSearch] = React.useState("")
  const [category, setCategory] = React.useState("")
  const [priority, setPriority] = React.useState("")
  const [status, setStatus] = React.useState("")
  const [sort, setSort] = React.useState("severity")

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = { sort }
      if (search) params.search = search
      if (category) params.category = category
      if (priority) params.priority = priority
      if (status) params.status = status
      const { reports } = await api.listReports(params)
      setReports(reports)
    } finally {
      setLoading(false)
    }
  }, [search, category, priority, status, sort])

  React.useEffect(() => {
    if (ready) load()
  }, [ready, load])

  const upvote = async (report: Report) => {
    const updated = await api.upvote(report.id)
    setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
    if (selected?.id === updated.id) setSelected(updated)
  }

  if (!ready || !user) return <LoadingScreen />

  if (selected) {
    return (
      <Shell user={user} title="Issue detail">
        <Button variant="ghost" className="mb-3 px-2" onClick={() => setSelected(null)}>
          <IconArrowLeft size={16} /> Back to feed
        </Button>
        <ReportDetail report={selected} onUpvote={() => upvote(selected)} />
      </Shell>
    )
  }

  return (
    <Shell user={user} title="Public issue feed">
      <div className="space-y-3">
        <div className="relative">
          <IconSearch size={16} className="absolute top-2.5 left-2.5 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)}
                 placeholder="Search issues…" className="pl-8" />
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="severity">Most severe</option>
            <option value="upvotes">Most upvoted</option>
            <option value="recent">Most recent</option>
          </Select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : reports.length === 0 ? (
          <Card className="py-8 text-center text-sm text-muted-foreground">
            No issues match these filters.
          </Card>
        ) : (
          <div className="space-y-2">
            {reports.map((r) => (
              <ReportCard key={r.id} report={r}
                          onOpen={() => setSelected(r)}
                          onUpvote={() => upvote(r)} />
            ))}
          </div>
        )}
      </div>
    </Shell>
  )
}
