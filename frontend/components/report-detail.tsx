"use client"

// Report detail — shared by the citizen feed (read-only) and the admin panel
// (with an edit block). Includes the status timeline (Stretch item) built from
// notificationLog.

import { IconChevronUp, IconMapPin } from "@tabler/icons-react"

import type { Report } from "@/lib/types"
import { PriorityBadge, StatusBadge } from "@/components/badges"

export function ReportDetail({
  report, onUpvote, children,
}: {
  report: Report
  onUpvote?: () => void
  children?: React.ReactNode // admin edit block slots in here
}) {
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          <PriorityBadge priority={report.priority} />
          <StatusBadge status={report.status} />
          <span className="text-xs text-muted-foreground">{report.category}</span>
        </div>
        <h2 className="text-lg leading-tight font-semibold">{report.title}</h2>
        {report.neighborhood && (
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <IconMapPin size={13} /> {report.neighborhood}
          </p>
        )}
      </div>

      {report.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={report.imageUrl} alt="Reported issue" className="w-full rounded-lg object-cover" />
      )}

      <div className="rounded-lg border bg-primary/5 p-3 text-sm">
        <p className="font-medium">AI assessment</p>
        <p className="mt-1">{report.aiSummary}</p>
        <p className="mt-1 text-xs text-muted-foreground">{report.aiReasoning}</p>
        <dl className="mt-2 grid grid-cols-2 gap-1 text-xs">
          <dt className="text-muted-foreground">Severity</dt>
          <dd>{report.severityScore}/100</dd>
          <dt className="text-muted-foreground">Department</dt>
          <dd>{report.department}</dd>
          <dt className="text-muted-foreground">Recommended</dt>
          <dd>{report.recommendedAction}</dd>
          <dt className="text-muted-foreground">Est. response</dt>
          <dd>{report.estResponseTime}</dd>
        </dl>
      </div>

      <div>
        <p className="text-xs font-medium text-muted-foreground">Full description</p>
        <p className="mt-1 text-sm whitespace-pre-wrap">{report.description}</p>
        {report.transcript && (
          <p className="mt-2 rounded-md bg-muted p-2 text-xs text-muted-foreground italic">
            Voice: “{report.transcript}”
          </p>
        )}
      </div>

      {report.fieldNotes && (
        <div className="rounded-lg border-l-4 border-primary bg-muted/50 p-3">
          <p className="text-xs font-medium text-muted-foreground">Field notes</p>
          <p className="mt-0.5 text-sm">{report.fieldNotes}</p>
        </div>
      )}

      {onUpvote && (
        <button
          onClick={onUpvote}
          className="flex w-full items-center justify-center gap-2 rounded-md border py-2 text-sm font-medium hover:bg-muted"
        >
          <IconChevronUp size={16} /> This affects me too ({report.upvotes})
        </button>
      )}

      {children}

      {/* Status timeline */}
      {report.notificationLog && report.notificationLog.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Activity</p>
          <ol className="space-y-2 border-l pl-4">
            {report.notificationLog.map((line, i) => (
              <li key={i} className="relative text-xs">
                <span className="absolute top-1 -left-[21px] h-2 w-2 rounded-full bg-primary" />
                {line}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
