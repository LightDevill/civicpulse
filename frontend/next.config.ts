import type { NextConfig } from "next"

// All /api and /uploads traffic is proxied to the Flask backend, so the
// frontend never needs to know the backend origin and cookies/CORS stay simple.
const BACKEND = process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:5001"

// Shared demo key for the admin map tile, so teammates get a working map
// straight after `git clone` with no extra setup. Override locally by putting
// NEXT_PUBLIC_GOOGLE_MAPS_API_KEY in frontend/.env.local.
//
// SECURITY: this key is committed to a public repo AND is embedded in the
// browser bundle, so treat it as fully public. It must be locked down in
// Google Cloud Console: Application restrictions -> HTTP referrers
// (http://localhost:3000/* plus any deploy domain), and API restrictions ->
// "Maps JavaScript API" only. Rotate it if it is ever used beyond this demo.
const DEMO_MAPS_KEY = "AIzaSyB0DB5JI_hcxAZOKiPoZi9MFrftNZdcMVw"

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:
      process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? DEMO_MAPS_KEY,
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND}/api/:path*` },
      { source: "/uploads/:path*", destination: `${BACKEND}/uploads/:path*` },
    ]
  },
}

export default nextConfig
