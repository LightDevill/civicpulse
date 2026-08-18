"use client"

// Admin map tile: where reports are coming from.
//
// Two rendering paths behind one component:
//   • Google Maps  — used when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is set.
//   • OSM fallback — a small self-contained slippy map (Web Mercator tiles),
//     so the dashboard still shows real geography with no key and no extra
//     npm dependency. Without this the tile would simply be blank for anyone
//     who hasn't provisioned a billing-enabled Google Cloud key.
//
// Markers are colour-coded by priority and always paired with a text legend
// (PRD §8: never rely on colour alone). Clicking a marker opens that report.

import * as React from "react"
import { IconMapPin, IconMinus, IconPlus, IconCrosshair } from "@tabler/icons-react"

import type { Priority, Report } from "@/lib/types"
import { Card } from "@/components/ui/controls"
import { cn } from "@/lib/utils"

const GOOGLE_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ""
const TILE = 256

const PRIORITY_COLOR: Record<Priority, string> = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#ca8a04",
  Low: "#16a34a",
}

type Located = Report & { latitude: number; longitude: number }

function isLocated(r: Report): r is Located {
  return typeof r.latitude === "number" && typeof r.longitude === "number"
}

// ---------------------------------------------------------------- projection

/** Web Mercator: lng/lat -> world pixel coordinates at a given zoom. */
function project(lat: number, lng: number, zoom: number) {
  const world = TILE * 2 ** zoom
  const x = ((lng + 180) / 360) * world
  const s = Math.sin((lat * Math.PI) / 180)
  const clamped = Math.min(Math.max(s, -0.9999), 0.9999)
  const y = (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * world
  return { x, y }
}

/** Smallest zoom at which every point fits inside w x h with padding. */
function zoomToFit(points: Located[], w: number, h: number) {
  if (points.length === 0) return 12
  if (points.length === 1) return 15
  for (let z = 18; z >= 2; z--) {
    const xs = points.map((p) => project(p.latitude, p.longitude, z).x)
    const ys = points.map((p) => project(p.latitude, p.longitude, z).y)
    const dx = Math.max(...xs) - Math.min(...xs)
    const dy = Math.max(...ys) - Math.min(...ys)
    if (dx < w * 0.8 && dy < h * 0.8) return z
  }
  return 2
}

function centroid(points: Located[]) {
  const lat = points.reduce((s, p) => s + p.latitude, 0) / points.length
  const lng = points.reduce((s, p) => s + p.longitude, 0) / points.length
  return { lat, lng }
}

// ------------------------------------------------------------------ the tile

export function IssueMap({
  reports,
  onOpen,
}: {
  reports: Report[]
  onOpen?: (r: Report) => void
}) {
  const located = React.useMemo(() => reports.filter(isLocated), [reports])
  const missing = reports.length - located.length

  return (
    <Card className="space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          <IconMapPin size={13} className="mr-1 inline align-[-2px]" />
          Where reports are coming from
        </p>
        <span className="text-[11px] text-muted-foreground">
          {located.length} mapped
          {missing > 0 && ` · ${missing} without location`}
        </span>
      </div>

      {located.length === 0 ? (
        <div className="flex h-56 items-center justify-center rounded-lg border border-dashed bg-muted/40 text-center text-xs text-muted-foreground">
          No reports have coordinates yet.
          <br />
          Submit one with location enabled to see it here.
        </div>
      ) : GOOGLE_KEY ? (
        <GoogleMap points={located} onOpen={onOpen} />
      ) : (
        <FallbackMap points={located} onOpen={onOpen} />
      )}

      <Legend showKeyHint={!GOOGLE_KEY} />
    </Card>
  )
}

function Legend({ showKeyHint }: { showKeyHint: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {(Object.keys(PRIORITY_COLOR) as Priority[]).map((p) => (
        <span key={p} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-white"
            style={{ background: PRIORITY_COLOR[p] }}
          />
          {p}
        </span>
      ))}
      {showKeyHint && (
        <span className="ml-auto text-[10px] text-muted-foreground/70">
          OpenStreetMap · set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY for Google Maps
        </span>
      )}
    </div>
  )
}

// ------------------------------------------------------------- google maps

declare global {
  interface Window {
    google?: any
    __civicMapsCb?: () => void
  }
}

/** Load the Google Maps JS API once, shared across mounts. */
let googleLoader: Promise<void> | null = null
function loadGoogleMaps(key: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve()
  if (window.google?.maps) return Promise.resolve()
  if (googleLoader) return googleLoader

  googleLoader = new Promise<void>((resolve, reject) => {
    // The Maps API must only ever be injected once per page. Module state is
    // not enough — a hot reload re-evaluates this module and would append a
    // second <script>, which makes the API misbehave and the map never paint.
    // So check the DOM as the source of truth.
    const existing = document.querySelector<HTMLScriptElement>("script[data-civic-maps]")
    if (existing) {
      if (window.google?.maps) return resolve()
      existing.addEventListener("load", () => resolve())
      existing.addEventListener("error", () => reject(new Error("Google Maps failed to load")))
      return
    }

    const script = document.createElement("script")
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}` +
      `&callback=__civicMapsCb&loading=async`
    script.async = true
    script.dataset.civicMaps = "1"
    window.__civicMapsCb = () => resolve()
    script.onerror = () => reject(new Error("Google Maps failed to load"))
    document.head.appendChild(script)
  })
  return googleLoader
}

function GoogleMap({ points, onOpen }: { points: Located[]; onOpen?: (r: Report) => void }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const mapRef = React.useRef<any>(null)
  const markersRef = React.useRef<any[]>([])
  const [error, setError] = React.useState("")

  React.useEffect(() => {
    let cancelled = false
    loadGoogleMaps(GOOGLE_KEY)
      .then(() => {
        const host = ref.current
        if (cancelled || !host || !window.google?.maps) return
        const maps = window.google.maps

        // Re-create the map if we have none yet, or if React handed us a new
        // container node (StrictMode remounts, route re-entry).
        if (!mapRef.current || mapRef.current.getDiv() !== host) {
          mapRef.current = new maps.Map(host, {
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            zoomControl: true,
          })
          markersRef.current = []
        }
        const map = mapRef.current

        // Replace markers rather than stacking them up on every data refresh.
        markersRef.current.forEach((m) => m.setMap(null))
        markersRef.current = []

        const bounds = new maps.LatLngBounds()
        points.forEach((p) => {
          const marker = new maps.Marker({
            map,
            position: { lat: p.latitude, lng: p.longitude },
            // Hover text carries the same detail the fallback marker shows.
            title: `${p.title} — ${p.priority} · ${p.status}`,
            icon: {
              path: maps.SymbolPath.CIRCLE,
              scale: 8,
              fillColor: PRIORITY_COLOR[p.priority],
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: 2,
            },
          })
          marker.addListener("click", () => onOpen?.(p))
          markersRef.current.push(marker)
          bounds.extend(marker.getPosition()!)
        })

        if (points.length === 1) {
          map.setCenter(bounds.getCenter())
          map.setZoom(15)
        } else if (points.length > 1) {
          map.fitBounds(bounds, 40)
        }
      })
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [points, onOpen])

  if (error) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed bg-muted/40 px-4 text-center text-xs text-red-700">
        {error}. Check the API key and that the Maps JavaScript API is enabled.
      </div>
    )
  }
  return <div ref={ref} className="h-56 w-full overflow-hidden rounded-lg border" />
}

// ------------------------------------------------------- keyless OSM fallback

function FallbackMap({ points, onOpen }: { points: Located[]; onOpen?: (r: Report) => void }) {
  const boxRef = React.useRef<HTMLDivElement>(null)
  const [size, setSize] = React.useState({ w: 0, h: 224 })
  const [view, setView] = React.useState<{ lat: number; lng: number; zoom: number } | null>(null)
  const drag = React.useRef<{ x: number; y: number } | null>(null)

  // Measure the container so we can fit the points to it. Measured
  // synchronously first so the very first paint already has a size, then kept
  // in sync by the observer.
  React.useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => {
      const { width, height } = el.getBoundingClientRect()
      if (width > 0 && height > 0) {
        setSize((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }))
      }
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fit = React.useCallback(() => {
    if (!size.w) return
    const c = centroid(points)
    setView({ ...c, zoom: zoomToFit(points, size.w, size.h) })
  }, [points, size.w, size.h])

  // Fit once we know the size, and refit when the point set changes.
  React.useEffect(() => {
    fit()
  }, [fit])

  const { w, h } = size
  const ready = Boolean(view) && w > 0

  // Geometry for the current view (only meaningful once ready).
  let originX = 0
  let originY = 0
  const tiles: { key: string; url: string; left: number; top: number }[] = []

  if (view && ready) {
    const center = project(view.lat, view.lng, view.zoom)
    originX = center.x - w / 2
    originY = center.y - h / 2

    // Tiles covering the viewport.
    const world = 2 ** view.zoom
    const x0 = Math.floor(originX / TILE)
    const y0 = Math.floor(originY / TILE)
    const x1 = Math.floor((originX + w) / TILE)
    const y1 = Math.floor((originY + h) / TILE)
    for (let tx = x0; tx <= x1; tx++) {
      for (let ty = y0; ty <= y1; ty++) {
        if (ty < 0 || ty >= world) continue
        const wrapped = ((tx % world) + world) % world
        tiles.push({
          key: `${tx}/${ty}`,
          url: `https://tile.openstreetmap.org/${view.zoom}/${wrapped}/${ty}.png`,
          left: tx * TILE - originX,
          top: ty * TILE - originY,
        })
      }
    }
  }

  const pan = (dx: number, dy: number) => {
    if (!view) return
    const c = project(view.lat, view.lng, view.zoom)
    const nx = c.x - dx
    const ny = c.y - dy
    const worldPx = TILE * 2 ** view.zoom
    const lng = (nx / worldPx) * 360 - 180
    const n = Math.PI - (2 * Math.PI * ny) / worldPx
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
    setView({ lat, lng, zoom: view.zoom })
  }

  return (
    <div
      ref={boxRef}
      className="relative h-56 w-full cursor-grab overflow-hidden rounded-lg border bg-[#aad3df] active:cursor-grabbing"
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!drag.current) return
        const dx = e.clientX - drag.current.x
        const dy = e.clientY - drag.current.y
        drag.current = { x: e.clientX, y: e.clientY }
        pan(dx, dy)
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      {tiles.map((t) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={t.key}
          src={t.url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute select-none"
          style={{ left: t.left, top: t.top, width: TILE, height: TILE }}
        />
      ))}

      {view && ready && points.map((p) => {
        const q = project(p.latitude, p.longitude, view.zoom)
        const left = q.x - originX
        const top = q.y - originY
        if (left < -20 || top < -20 || left > w + 20 || top > h + 20) return null
        return (
          <button
            key={p.id}
            type="button"
            title={`${p.title} — ${p.priority} · ${p.status}`}
            onClick={() => onOpen?.(p)}
            className="absolute z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white transition hover:scale-150"
            style={{ left, top, background: PRIORITY_COLOR[p.priority] }}
          >
            <span className="sr-only">{p.title}</span>
          </button>
        )
      })}

      {/* controls */}
      {view && ready && (
        <div className="absolute right-1.5 top-1.5 z-20 flex flex-col gap-1">
          <MapBtn label="Zoom in" onClick={() => setView({ ...view, zoom: Math.min(18, view.zoom + 1) })}>
            <IconPlus size={13} />
          </MapBtn>
          <MapBtn label="Zoom out" onClick={() => setView({ ...view, zoom: Math.max(2, view.zoom - 1) })}>
            <IconMinus size={13} />
          </MapBtn>
          <MapBtn label="Fit all reports" onClick={fit}>
            <IconCrosshair size={13} />
          </MapBtn>
        </div>
      )}

      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-0 right-0 z-20 bg-white/70 px-1 text-[9px] text-slate-700 hover:underline"
      >
        © OpenStreetMap
      </a>
    </div>
  )
}

function MapBtn({
  children, label, onClick,
}: {
  children: React.ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "flex h-6 w-6 items-center justify-center rounded border bg-white/90 text-slate-700",
        "shadow-sm transition hover:bg-white",
      )}
    >
      {children}
    </button>
  )
}
