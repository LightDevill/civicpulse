"use client"

// Shared report card used in the feed and the admin queue.

import { IconChevronUp, IconMapPin } from "@tabler/icons-react"

import type { Report } from "@/lib/types"
import { PriorityBadge, StatusBadge } from "@/components/badges"

function timeAgo(iso: string): string {
  const secs = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  const units: [number, string][] = [
    [86400, "d"], [3600, "h"], [60, "m"],
  ]
  for (const [s, label] of units) {
    if (secs >= s) return `${Math.floor(secs / s)}${label} ago`
  }
  return "just now"
}

export function ReportCard({
  report, onOpen, onUpvote,
}: {
  report: Report
  onOpen: () => void
  onUpvote?: () => void
}) {
  return (
    <div className="rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex gap-3">
        {report.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={report.imageUrl} alt="" className="h-16 w-16 flex-none rounded-md object-cover" />
        )}
        <button onClick={onOpen} className="min-w-0 flex-1 text-left">
          <p className="truncate text-sm font-semibold">{report.title}</p>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{report.aiSummary}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <PriorityBadge priority={report.priority} />
            <StatusBadge status={report.status} />
            <span className="text-[11px] text-muted-foreground">{report.category}</span>
          </div>
          {report.neighborhood && (
            <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
              <IconMapPin size={12} /> {report.neighborhood} · {timeAgo(report.createdAt)}
            </p>
          )}
        </button>
        {onUpvote && (
          <button
            onClick={onUpvote}
            className="flex flex-none flex-col items-center rounded-md border px-2 py-1 text-xs hover:bg-muted"
            aria-label="Upvote"
          >
            <IconChevronUp size={16} />
            <span className="font-medium">{report.upvotes}</span>
          </button>
        )}
      </div>
    </div>
  )
}
