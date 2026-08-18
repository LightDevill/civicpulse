"use client"

// Marketing landing. Showcases the product with the uploaded UI components:
// FloatingNav, ThreeDMarquee (hero), MacbookScroll (dashboard showcase), and
// Timeline (how it works). All CTAs lead into the real app at /login.

import * as React from "react"
import Link from "next/link"
import {
  IconArrowRight,
  IconClipboardList,
  IconHome,
  IconInfoCircle,
  IconSparkles,
} from "@tabler/icons-react"

import { FloatingNav } from "@/components/ui/floating-navbar"
import { ThreeDMarquee } from "@/components/ui/3d-marquee"
import { MacbookScroll } from "@/components/ui/macbook-scroll"
import { Timeline } from "@/components/ui/timeline"
import { dashboardShot, marqueeImages } from "@/lib/showcase"

const NAV_ITEMS = [
  { name: "Home", link: "#top", icon: <IconHome size={16} /> },
  { name: "How it works", link: "#how", icon: <IconInfoCircle size={16} /> },
  { name: "Feed", link: "/feed", icon: <IconClipboardList size={16} /> },
]

export default function LandingPage() {
  return (
    <div id="top" className="min-h-svh bg-white">
      <FloatingNav navItems={NAV_ITEMS} ctaLabel="Log in" ctaLink="/login" />

      {/* Hero with the 3D marquee behind the message */}
      <section className="relative mx-auto flex min-h-svh w-full flex-col items-center justify-center overflow-hidden px-4">
        <div className="absolute inset-0 z-0">
          <ThreeDMarquee images={marqueeImages} className="h-full rounded-none" />
          <div className="absolute inset-0 bg-slate-950/70" />
        </div>

        <div className="relative z-10 mx-auto max-w-3xl text-center text-white">
          <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur">
            <IconSparkles size={14} /> AI-powered civic triage
          </span>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Report a civic issue.
            <br />
            Watch your city respond.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-slate-200 sm:text-lg">
            Snap a photo, speak, or type. CivicPulse understands the problem,
            sets its priority, routes it to the right department, and tracks it
            to resolution.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            >
              Report an issue <IconArrowRight size={16} />
            </Link>
            <Link
              href="/feed"
              className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
            >
              Browse the public feed
            </Link>
          </div>
          <p className="mt-6 text-xs text-slate-300">
            Demo admin: admin@civicpulse.gov · admin1234
          </p>
        </div>
      </section>

      {/* Dashboard showcase inside a laptop */}
      <section className="overflow-hidden bg-slate-50">
        <MacbookScroll
          src={dashboardShot}
          title={
            <span className="text-slate-800">
              See it from the city&apos;s side.
              <br />
              A live municipal operations dashboard.
            </span>
          }
          badge={
            <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white">
              CivicPulse
            </span>
          }
          showGradient
        />
      </section>

      {/* How it works timeline */}
      <section id="how">
        <Timeline data={TIMELINE} />
      </section>

      {/* Footer CTA */}
      <section className="bg-primary py-16 text-center text-primary-foreground">
        <h2 className="text-2xl font-bold sm:text-3xl">Ready to report something?</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-blue-100">
          Create a free citizen account, or sign in as city staff to manage the
          queue.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-primary transition hover:bg-blue-50"
        >
          Get started <IconArrowRight size={16} />
        </Link>
        <p className="mt-8 text-xs text-blue-200">
          CivicPulse — AI-powered civic issue reporting &amp; municipal ops.
        </p>
      </section>
    </div>
  )
}

function Step({ text }: { text: string }) {
  return (
    <p className="mb-3 flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300 md:text-base">
      <span className="mt-1.5 block h-1.5 w-1.5 flex-none rounded-full bg-primary" />
      {text}
    </p>
  )
}

const TIMELINE = [
  {
    title: "Report",
    content: (
      <div>
        <Step text="A citizen describes the issue in text, records it by voice, or snaps a photo." />
        <Step text="Real device GPS pins the exact spot; a landmark can be added by hand." />
        <p className="mt-2 text-xs text-neutral-500">
          Voice uses on-device speech recognition. Photos upload to real storage.
        </p>
      </div>
    ),
  },
  {
    title: "AI triage",
    content: (
      <div>
        <Step text="The report — text, transcript, and photo — is understood in one pass." />
        <Step text="Category, a 0–100 severity score, and a plain-language reason come back instantly." />
        <Step text="The citizen can adjust any field before submitting." />
      </div>
    ),
  },
  {
    title: "Route",
    content: (
      <div>
        <Step text="Each issue is auto-assigned to the responsible department with an SLA target." />
        <Step text="Duplicate reports of the same spot are merged and raise the priority." />
      </div>
    ),
  },
  {
    title: "Resolve",
    content: (
      <div>
        <Step text="City staff work the priority queue, update status, and add field notes." />
        <Step text="The citizen sees every status change reflected on their next visit." />
      </div>
    ),
  },
]
