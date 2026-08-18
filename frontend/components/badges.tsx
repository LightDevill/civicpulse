// Priority / status badges. Color + text label always paired (PRD §8:
// never rely on color alone).

import type { IssueStatus, Priority } from "@/lib/types"
import { cn } from "@/lib/utils"

const PRIORITY_STYLES: Record<Priority, string> = {
  Critical: "bg-red-100 text-red-800 border-red-200",
  High: "bg-orange-100 text-orange-800 border-orange-200",
  Medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
  Low: "bg-green-100 text-green-800 border-green-200",
}

const STATUS_STYLES: Record<IssueStatus, string> = {
  Submitted: "bg-slate-100 text-slate-700 border-slate-200",
  Triaged: "bg-indigo-100 text-indigo-800 border-indigo-200",
  "In Progress": "bg-orange-100 text-orange-800 border-orange-200",
  Resolved: "bg-green-100 text-green-800 border-green-200",
}

const base =
  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  return <span className={cn(base, PRIORITY_STYLES[priority], className)}>{priority}</span>
}

export function StatusBadge({ status, className }: { status: IssueStatus; className?: string }) {
  return <span className={cn(base, STATUS_STYLES[status], className)}>{status}</span>
}
