"use client"

// Citizen Portal: report form (text required; real photo upload, real
// geolocation, real Web Speech voice) -> editable AI triage review -> real
// submit -> success state.

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  IconCamera,
  IconCircleCheck,
  IconMapPin,
  IconMicrophone,
  IconPlayerStopFilled,
  IconSparkles,
  IconX,
} from "@tabler/icons-react"

import { api } from "@/lib/api"
import {
  CATEGORIES,
  DEPARTMENTS,
  PRIORITIES,
  type Report,
  type TriageResult,
} from "@/lib/types"
import { LoadingScreen, Shell, useSession } from "@/components/shell"
import { PriorityBadge } from "@/components/badges"
import { Button, Card, ErrorText, Input, Label, Select, Textarea } from "@/components/ui/controls"

type Step = "form" | "triaging" | "review" | "submitting" | "done"

// Web Speech API types are not in lib.dom for all targets — narrow manually.
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: any) => void) | null
  onerror: ((event: any) => void) | null
  onend: (() => void) | null
}

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null
  const w = window as any
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export default function CitizenPage() {
  const { user, ready } = useSession("citizen")
  const router = useRouter()

  const [step, setStep] = React.useState<Step>("form")
  const [error, setError] = React.useState("")

  // form fields
  const [title, setTitle] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [neighborhood, setNeighborhood] = React.useState("")

  // photo
  const [file, setFile] = React.useState<File | null>(null)
  const [preview, setPreview] = React.useState<string | null>(null)
  const [dragOver, setDragOver] = React.useState(false)

  // location
  const [coords, setCoords] = React.useState<{ lat: number; lng: number } | null>(null)
  const [geoState, setGeoState] = React.useState<"idle" | "asking" | "ok" | "denied">("idle")

  // voice
  const [voiceSupported, setVoiceSupported] = React.useState<boolean | null>(null)
  const [recording, setRecording] = React.useState(false)
  const [transcript, setTranscript] = React.useState("")
  const recognizerRef = React.useRef<SpeechRecognitionLike | null>(null)

  // triage review (editable)
  const [triage, setTriage] = React.useState<TriageResult | null>(null)
  const [submitted, setSubmitted] = React.useState<Report | null>(null)

  React.useEffect(() => {
    setVoiceSupported(getSpeechRecognition() !== null)
  }, [])

  // ---- photo -------------------------------------------------------------

  const acceptFile = (f: File | undefined | null) => {
    if (!f) return
    if (!f.type.startsWith("image/")) {
      setError("Please choose an image file.")
      return
    }
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  // ---- location ----------------------------------------------------------

  const captureLocation = () => {
    if (!("geolocation" in navigator)) {
      setGeoState("denied")
      return
    }
    setGeoState("asking")
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setGeoState("ok")
      },
      () => setGeoState("denied"),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  // ---- voice -------------------------------------------------------------

  const toggleRecording = () => {
    const Ctor = getSpeechRecognition()
    if (!Ctor) return
    if (recording) {
      recognizerRef.current?.stop()
      return
    }
    const rec = new Ctor()
    rec.lang = "en-IN"
    rec.continuous = true
    rec.interimResults = true
    let finalText = transcript
    rec.onresult = (event: any) => {
      let interim = ""
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript
        if (event.results[i].isFinal) finalText = `${finalText} ${chunk}`.trim()
        else interim += chunk
      }
      setTranscript(`${finalText} ${interim}`.trim())
    }
    rec.onerror = () => setRecording(false)
    rec.onend = () => {
      setTranscript(finalText)
      setRecording(false)
    }
    recognizerRef.current = rec
    setRecording(true)
    rec.start()
  }

  // ---- triage + submit ---------------------------------------------------

  const runTriage = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (!description.trim() && !transcript.trim()) {
      setError("Describe the issue in text or record it by voice.")
      return
    }
    if (!coords && !neighborhood.trim()) {
      setError("Location is required — use GPS or enter an area / landmark.")
      return
    }
    setStep("triaging")
    try {
      const result = await api.triage({
        description: description.trim(),
        transcript: transcript.trim() || undefined,
        neighborhood: neighborhood.trim() || undefined,
        latitude: coords?.lat,
        longitude: coords?.lng,
      })
      setTriage(result)
      setStep("review")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Triage failed.")
      setStep("form")
    }
  }

  const submitReport = async () => {
    if (!triage) return
    setError("")
    setStep("submitting")
    try {
      let imageUrl: string | undefined
      if (file) imageUrl = await api.uploadImage(file)
      const report = await api.createReport({
        title: title.trim() || triage.aiSummary.slice(0, 100),
        description: description.trim() || transcript.trim(),
        transcript: transcript.trim() || undefined,
        imageUrl,
        latitude: coords?.lat,
        longitude: coords?.lng,
        neighborhood: neighborhood.trim(),
        category: triage.category,
        priority: triage.priority,
        severityScore: triage.severityScore,
        department: triage.department,
        aiSummary: triage.aiSummary,
        aiReasoning: triage.aiReasoning,
        recommendedAction: triage.recommendedAction,
        estResponseTime: triage.estResponseTime,
      })
      setSubmitted(report)
      setStep("done")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submitting failed.")
      setStep("review")
    }
  }

  const resetForm = () => {
    setStep("form")
    setTitle("")
    setDescription("")
    setNeighborhood("")
    setFile(null)
    setPreview(null)
    setCoords(null)
    setGeoState("idle")
    setTranscript("")
    setTriage(null)
    setSubmitted(null)
    setError("")
  }

  if (!ready || !user) return <LoadingScreen />

  return (
    <Shell user={user} title="Report an issue">
      {step === "done" && submitted ? (
        <SuccessView report={submitted} onAnother={resetForm} onFeed={() => router.push("/feed")} />
      ) : step === "review" || step === "submitting" ? (
        <ReviewView
          triage={triage!}
          setTriage={setTriage as (t: TriageResult) => void}
          busy={step === "submitting"}
          error={error}
          onBack={() => setStep("form")}
          onSubmit={submitReport}
        />
      ) : (
        <form onSubmit={runTriage} className="space-y-4">
          <div>
            <Label htmlFor="title">Title (optional)</Label>
            <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)}
                   placeholder="e.g. Pothole near the school gate" maxLength={150} />
          </div>

          <div>
            <Label htmlFor="desc">What&apos;s the problem? *</Label>
            <Textarea id="desc" rows={4} value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the issue — what, where, since when, who it affects." />
          </div>

          {/* Voice */}
          <Card className="space-y-2 p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Voice description</p>
              {voiceSupported ? (
                <Button type="button" variant={recording ? "danger" : "outline"}
                        className="px-3 py-1.5" onClick={toggleRecording}>
                  {recording ? <IconPlayerStopFilled size={16} /> : <IconMicrophone size={16} />}
                  {recording ? "Stop" : "Record"}
                </Button>
              ) : voiceSupported === false ? (
                <span className="text-xs text-muted-foreground">
                  Not supported in this browser — use Chrome or Edge, or type instead.
                </span>
              ) : null}
            </div>
            {recording && (
              <p className="text-xs text-red-600">● Listening… speak normally, tap Stop when done.</p>
            )}
            {transcript && (
              <div className="rounded-md bg-muted p-2 text-sm">
                <p className="mb-1 text-[11px] font-medium text-muted-foreground">Transcript (editable)</p>
                <Textarea rows={2} value={transcript} onChange={(e) => setTranscript(e.target.value)} />
              </div>
            )}
          </Card>

          {/* Photo */}
          <Card
            className={`p-3 ${dragOver ? "border-primary bg-primary/5" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              acceptFile(e.dataTransfer.files?.[0])
            }}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Photo</p>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
                <IconCamera size={16} /> Choose
                <input type="file" accept="image/*" className="hidden"
                       onChange={(e) => acceptFile(e.target.files?.[0])} />
              </label>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Drag &amp; drop works too. Max 8 MB.</p>
            {preview && (
              <div className="relative mt-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="Selected" className="max-h-40 w-full rounded-md object-cover" />
                <button type="button" aria-label="Remove photo"
                        onClick={() => { setFile(null); setPreview(null) }}
                        className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white">
                  <IconX size={14} />
                </button>
              </div>
            )}
          </Card>

          {/* Location */}
          <Card className={`space-y-2 p-3 ${!coords && !neighborhood.trim() ? "border-orange-300" : ""}`}>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                Location <span className="text-red-500">*</span>
              </p>
              <Button type="button" variant="outline" className="px-3 py-1.5" onClick={captureLocation}>
                <IconMapPin size={16} />
                {geoState === "asking" ? "Locating…" : coords ? "Update GPS" : "Use my location"}
              </Button>
            </div>
            {coords && (
              <p className="text-xs text-green-700">
                ✓ GPS captured: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </p>
            )}
            {geoState === "denied" && (
              <p className="text-xs text-orange-700">
                GPS unavailable — please fill in the area / landmark below.
              </p>
            )}
            <div>
              <Label htmlFor="hood">
                Area / landmark{!coords && <span className="text-red-500"> *</span>}
              </Label>
              <Input
                id="hood"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="e.g. Elm Avenue, near the north park gate"
                maxLength={120}
                required={!coords}
              />
            </div>
            {!coords && !neighborhood.trim() && (
              <p className="text-xs text-muted-foreground">
                Provide GPS location or enter an area / landmark to continue.
              </p>
            )}
          </Card>

          <ErrorText>{error}</ErrorText>

          <Button type="submit" disabled={step === "triaging"} className="w-full">
            <IconSparkles size={16} />
            {step === "triaging" ? "Reading report → estimating severity → routing…" : "Run AI triage"}
          </Button>
        </form>
      )}
    </Shell>
  )
}

function ReviewView({
  triage, setTriage, busy, error, onBack, onSubmit,
}: {
  triage: TriageResult
  setTriage: (t: TriageResult) => void
  busy: boolean
  error: string
  onBack: () => void
  onSubmit: () => void
}) {
  return (
    <div className="space-y-4">
      <Card className="space-y-1 border-primary/30 bg-primary/5">
        <div className="flex items-center gap-2">
          <IconSparkles size={16} className="text-primary" />
          <p className="text-sm font-semibold">AI triage result — review and adjust</p>
        </div>
        <p className="text-sm">{triage.aiSummary}</p>
        <p className="text-xs text-muted-foreground">{triage.aiReasoning}</p>
        <p className="text-xs text-muted-foreground">
          Recommended: {triage.recommendedAction} · Est. response {triage.estResponseTime}
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Category</Label>
          <Select value={triage.category}
                  onChange={(e) => setTriage({ ...triage, category: e.target.value as TriageResult["category"] })}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </div>
        <div>
          <Label>Priority</Label>
          <Select value={triage.priority}
                  onChange={(e) => setTriage({ ...triage, priority: e.target.value as TriageResult["priority"] })}>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </Select>
        </div>
      </div>
      <div>
        <Label>Department</Label>
        <Select value={triage.department}
                onChange={(e) => setTriage({ ...triage, department: e.target.value as TriageResult["department"] })}>
          {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
        </Select>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Severity {triage.severityScore}/100</span>
        <PriorityBadge priority={triage.priority} />
      </div>

      <ErrorText>{error}</ErrorText>

      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={onBack} disabled={busy}>
          Back
        </Button>
        <Button className="flex-1" onClick={onSubmit} disabled={busy}>
          {busy ? "Submitting…" : "Submit report"}
        </Button>
      </div>
    </div>
  )
}

function SuccessView({
  report, onAnother, onFeed,
}: {
  report: Report
  onAnother: () => void
  onFeed: () => void
}) {
  return (
    <div className="space-y-4 pt-8 text-center">
      <IconCircleCheck size={56} className="mx-auto text-green-600" />
      <div>
        <h2 className="text-lg font-semibold">Report submitted</h2>
        <p className="text-sm text-muted-foreground">
          Routed to <span className="font-medium">{report.department}</span> · est. response{" "}
          {report.estResponseTime}
        </p>
      </div>
      <Card className="mx-auto max-w-xs text-left">
        <p className="text-sm font-medium">{report.title}</p>
        <div className="mt-1 flex gap-2">
          <PriorityBadge priority={report.priority} />
          <span className="text-xs text-muted-foreground">ID {report.id.slice(0, 8)}</span>
        </div>
      </Card>
      <div className="flex justify-center gap-2">
        <Button variant="outline" onClick={onAnother}>Report another</Button>
        <Button onClick={onFeed}>View in the feed</Button>
      </div>
    </div>
  )
}
