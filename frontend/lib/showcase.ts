// Self-contained showcase art for the landing page. Everything is an inline
// SVG data URI so the marquee and laptop screen always render — no external
// image hosts, no network dependency, no broken tiles offline.

function svg(markup: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`
}

type Tile = { label: string; sub: string; emoji: string; from: string; to: string }

const TILES: Tile[] = [
  { label: "Pothole", sub: "Elm Avenue", emoji: "🕳️", from: "#1e3a8a", to: "#2563eb" },
  { label: "Garbage", sub: "Rosewood Lane", emoji: "🗑️", from: "#166534", to: "#16a34a" },
  { label: "Street light", sub: "Central Park", emoji: "💡", from: "#a16207", to: "#eab308" },
  { label: "Water leak", sub: "Station Road", emoji: "💧", from: "#155e75", to: "#0891b2" },
  { label: "Sewage", sub: "Ward 2", emoji: "🚱", from: "#3730a3", to: "#4f46e5" },
  { label: "Fallen tree", sub: "Lakeview Drive", emoji: "🌳", from: "#14532d", to: "#22c55e" },
  { label: "Traffic signal", sub: "Market Square", emoji: "🚦", from: "#9a3412", to: "#ea580c" },
  { label: "Live wire", sub: "Sector 9", emoji: "⚡", from: "#7f1d1d", to: "#dc2626" },
  { label: "Stray dogs", sub: "Bus depot", emoji: "🐕", from: "#7c2d12", to: "#c2410c" },
  { label: "Flooding", sub: "Underpass", emoji: "🌊", from: "#0c4a6e", to: "#0284c7" },
  { label: "Encroachment", sub: "Main Bazaar", emoji: "🚧", from: "#713f12", to: "#ca8a04" },
  { label: "Air pollution", sub: "Industrial Rd", emoji: "🏭", from: "#334155", to: "#64748b" },
  { label: "Blocked drain", sub: "Ward 5", emoji: "🕳️", from: "#1e40af", to: "#3b82f6" },
  { label: "Broken bench", sub: "Riverside Park", emoji: "🪑", from: "#365314", to: "#65a30d" },
  { label: "Manhole open", sub: "5th Cross", emoji: "⚠️", from: "#854d0e", to: "#f59e0b" },
  { label: "No water", sub: "Hill Colony", emoji: "🚰", from: "#0e7490", to: "#06b6d4" },
]

function tile({ label, sub, emoji, from, to }: Tile): string {
  const id = label.replace(/\s/g, "")
  return svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='970' height='700' viewBox='0 0 970 700'>` +
      `<defs><linearGradient id='g${id}' x1='0' y1='0' x2='1' y2='1'>` +
      `<stop offset='0' stop-color='${from}'/><stop offset='1' stop-color='${to}'/></linearGradient></defs>` +
      `<rect width='970' height='700' rx='24' fill='url(#g${id})'/>` +
      `<circle cx='770' cy='140' r='240' fill='#ffffff' opacity='0.06'/>` +
      `<circle cx='160' cy='560' r='180' fill='#ffffff' opacity='0.05'/>` +
      `<text x='60' y='300' font-size='150'>${emoji}</text>` +
      `<text x='64' y='470' font-family='sans-serif' font-size='72' font-weight='700' fill='#ffffff'>${label}</text>` +
      `<text x='66' y='545' font-family='sans-serif' font-size='40' fill='#ffffff' opacity='0.85'>${sub}</text>` +
      `<text x='66' y='630' font-family='sans-serif' font-size='30' fill='#ffffff' opacity='0.6' letter-spacing='3'>CIVICPULSE REPORT</text>` +
      `</svg>`,
  )
}

// 16 tiles (the marquee wants a multiple of 4 for even columns).
export const marqueeImages: string[] = TILES.map(tile)

// A mock admin-dashboard screenshot for the MacBook lid.
export const dashboardShot: string = svg(
  `<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='750' viewBox='0 0 1200 750'>` +
    `<rect width='1200' height='750' fill='#f1f5f9'/>` +
    `<rect x='0' y='0' width='1200' height='70' fill='#1e40af'/>` +
    `<text x='40' y='34' font-family='sans-serif' font-size='16' fill='#bfdbfe' letter-spacing='3'>CIVICPULSE</text>` +
    `<text x='40' y='56' font-family='sans-serif' font-size='24' font-weight='700' fill='#ffffff'>Municipal dashboard</text>` +
    // metric cards
    `<g font-family='sans-serif'>` +
    `<rect x='40' y='100' width='260' height='110' rx='14' fill='#ffffff' stroke='#e2e8f0'/>` +
    `<text x='60' y='150' font-size='40' font-weight='700' fill='#1e40af'>18</text>` +
    `<text x='60' y='180' font-size='18' fill='#64748b'>Open</text>` +
    `<rect x='320' y='100' width='260' height='110' rx='14' fill='#ffffff' stroke='#e2e8f0'/>` +
    `<text x='340' y='150' font-size='40' font-weight='700' fill='#dc2626'>4</text>` +
    `<text x='340' y='180' font-size='18' fill='#64748b'>Critical</text>` +
    `<rect x='600' y='100' width='260' height='110' rx='14' fill='#ffffff' stroke='#e2e8f0'/>` +
    `<text x='620' y='150' font-size='40' font-weight='700' fill='#16a34a'>27</text>` +
    `<text x='620' y='180' font-size='18' fill='#64748b'>Resolved</text>` +
    `<rect x='880' y='100' width='280' height='110' rx='14' fill='#ffffff' stroke='#e2e8f0'/>` +
    `<text x='900' y='150' font-size='40' font-weight='700' fill='#334155'>49</text>` +
    `<text x='900' y='180' font-size='18' fill='#64748b'>Total</text>` +
    // queue rows
    `<text x='40' y='260' font-size='20' font-weight='700' fill='#0f172a'>Priority queue</text>` +
    rowSvg(285, "Water pipe burst flooding Station Road", "Critical", "#dc2626") +
    rowSvg(360, "Deep pothole near the school crossing", "High", "#ea580c") +
    rowSvg(435, "Traffic signal stuck at Market Square", "High", "#ea580c") +
    rowSvg(510, "Garbage uncollected on Rosewood Lane", "Medium", "#ca8a04") +
    rowSvg(585, "Street light out near Central Park", "Medium", "#ca8a04") +
    rowSvg(660, "Fallen branch blocking the cycle lane", "Low", "#16a34a") +
    `</g></svg>`,
)

function rowSvg(y: number, title: string, band: string, color: string): string {
  return (
    `<rect x='40' y='${y}' width='1120' height='60' rx='12' fill='#ffffff' stroke='#e2e8f0'/>` +
    `<rect x='56' y='${y + 18}' width='6' height='24' rx='3' fill='${color}'/>` +
    `<text x='80' y='${y + 38}' font-size='19' fill='#0f172a'>${title}</text>` +
    `<rect x='900' y='${y + 15}' width='200' height='30' rx='15' fill='${color}' opacity='0.15'/>` +
    `<text x='930' y='${y + 35}' font-size='16' font-weight='700' fill='${color}'>${band}</text>`
  )
}
