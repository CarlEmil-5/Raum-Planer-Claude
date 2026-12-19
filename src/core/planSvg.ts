import { furnitureParts, type Tone } from './catalog'
import { bounds, centroid, dist, formatArea, formatLength, labelPoint, pointInPolygon, polygonArea } from './geometry'
import type { Floor, Vec2 } from './model'

/**
 * Druckfertiger Grundriss als eigenständiges SVG (A4 quer), unabhängig von Bildschirm,
 * Zoom und Farbschema. Grundlage für Bild-, SVG- und PDF-Export.
 */

export interface PlanSheetOptions {
  title: string
  /** z. B. Datum; erscheint klein unter dem Titel */
  subtitle?: string
  showFurniture?: boolean
  showDimensions?: boolean
}

/** A4 quer bei 96 dpi */
export const SHEET = { width: 1123, height: 794, margin: 40, header: 64 } as const
const MM_PER_PX = 25.4 / 96

const TONE: Record<Tone, string> = {
  base: '#e1d6c7',
  soft: '#f6f1ea',
  dark: '#bfb19f',
  accent: '#9fb3bf',
  glass: '#d9e6ef',
  light: '#fbf0d9',
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const n = (v: number) => Math.round(v * 100) / 100

/** Gängige Maßstäbe, auf den nächstkleineren gerundet, damit alles aufs Blatt passt */
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000]

export function planSheet(floor: Floor, opts: PlanSheetOptions): { svg: string; scale: number } {
  const { width: W, height: H, margin: M, header: HD } = SHEET
  const pts: Vec2[] = [...floor.walls.flatMap((w) => [w.a, w.b]), ...floor.rooms.flatMap((r) => r.polygon)]
  const b = bounds(pts) ?? { min: { x: 0, y: 0 }, max: { x: 1, y: 1 } }
  const pad = 0.45 // Platz für Maße
  const bw = b.max.x - b.min.x + 2 * pad
  const bh = b.max.y - b.min.y + 2 * pad
  const areaW = W - 2 * M
  const areaH = H - 2 * M - HD
  // Pixel pro Meter, dann auf einen runden Maßstab 1:N abrunden
  const raw = Math.min(areaW / bw, areaH / bh)
  const rawScale = 1000 / (raw * MM_PER_PX) // 1:N
  const scaleN = SCALES.find((s) => s >= rawScale) ?? Math.ceil(rawScale / 100) * 100
  const k = 1000 / (scaleN * MM_PER_PX)
  const ox = M + (areaW - bw * k) / 2 - (b.min.x - pad) * k
  const oy = M + HD + (areaH - bh * k) / 2 - (b.min.y - pad) * k
  const X = (x: number) => n(ox + x * k)
  const Y = (y: number) => n(oy + y * k)
  const P = (p: Vec2) => `${X(p.x)},${Y(p.y)}`

  const out: string[] = []
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">`)
  out.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`)

  // Räume
  for (const r of floor.rooms) out.push(`<polygon points="${r.polygon.map(P).join(' ')}" fill="#faf7f2"/>`)

  // Möbel
  if (opts.showFurniture !== false) {
    for (const f of floor.furniture) {
      const parts = furnitureParts(f.shape, f.size).sort((a, c) => a.y + a.h - (c.y + c.h))
      out.push(`<g transform="translate(${X(f.position.x)} ${Y(f.position.y)}) rotate(${n(f.rotation)}) scale(${n(k)})" stroke="#8a8378" stroke-width="${n(0.8 / k)}">`)
      for (const p of parts) {
        const fill = TONE[p.tone]
        if (p.kind === 'box') out.push(`<rect x="${n(p.x - p.w / 2)}" y="${n(p.z - p.d / 2)}" width="${n(p.w)}" height="${n(p.d)}" fill="${fill}"/>`)
        else out.push(`<ellipse cx="${n(p.x)}" cy="${n(p.z)}" rx="${n(p.w / 2)}" ry="${n(p.d / 2)}" fill="${fill}"/>`)
      }
      out.push('</g>')
    }
  }

  // Wände
  for (const w of floor.walls) out.push(`<line x1="${X(w.a.x)}" y1="${Y(w.a.y)}" x2="${X(w.b.x)}" y2="${Y(w.b.y)}" stroke="#23211e" stroke-width="${n(Math.max(2, w.thickness * k))}" stroke-linecap="square"/>`)

  // Öffnungen
  for (const o of floor.openings) {
    const w = floor.walls.find((x) => x.id === o.wallId)
    if (!w) continue
    const len = dist(w.a, w.b) || 1
    const u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }
    const nn = { x: -u.y, y: u.x }
    const c = { x: w.a.x + u.x * o.offset, y: w.a.y + u.y * o.offset }
    const p1 = { x: c.x - (u.x * o.width) / 2, y: c.y - (u.y * o.width) / 2 }
    const p2 = { x: c.x + (u.x * o.width) / 2, y: c.y + (u.y * o.width) / 2 }
    const t = w.thickness / 2
    const off = (p: Vec2, d: number) => ({ x: p.x + nn.x * d, y: p.y + nn.y * d })
    out.push(`<line x1="${X(p1.x)}" y1="${Y(p1.y)}" x2="${X(p2.x)}" y2="${Y(p2.y)}" stroke="#ffffff" stroke-width="${n(Math.max(2, w.thickness * k) + 1.5)}"/>`)
    for (const p of [p1, p2]) out.push(`<line x1="${X(off(p, -t).x)}" y1="${Y(off(p, -t).y)}" x2="${X(off(p, t).x)}" y2="${Y(off(p, t).y)}" stroke="#23211e" stroke-width="1.2"/>`)
    if (o.kind === 'door') {
      const leaf = off(p1, o.width)
      const r = n(o.width * k)
      out.push(`<line x1="${X(p1.x)}" y1="${Y(p1.y)}" x2="${X(leaf.x)}" y2="${Y(leaf.y)}" stroke="#23211e" stroke-width="1.4"/>`)
      out.push(`<path d="M ${P(p2)} A ${r} ${r} 0 0 1 ${P(leaf)}" fill="none" stroke="#8a8378" stroke-width="0.8" stroke-dasharray="3 3"/>`)
    } else if (o.kind === 'window') {
      for (const d of [-t / 3, t / 3]) out.push(`<line x1="${X(off(p1, d).x)}" y1="${Y(off(p1, d).y)}" x2="${X(off(p2, d).x)}" y2="${Y(off(p2, d).y)}" stroke="#23211e" stroke-width="0.9"/>`)
    }
  }

  // Maße außen an den Wänden
  if (opts.showDimensions !== false) {
    const mid = centroid(pts.length ? pts : [{ x: 0, y: 0 }])
    const inRoom = (p: Vec2) => floor.rooms.some((r) => pointInPolygon(p, r.polygon))
    for (const w of floor.walls) {
      const len = dist(w.a, w.b)
      if (len * k < 40) continue
      // Nur Außenwände bemaßen (auf einer Seite liegt kein Raum), innen bleiben die Räume lesbar
      const mm = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
      const nv = { x: -(w.b.y - w.a.y) / len, y: (w.b.x - w.a.x) / len }
      const e = w.thickness / 2 + 0.15
      if (floor.rooms.length && inRoom({ x: mm.x + nv.x * e, y: mm.y + nv.y * e }) && inRoom({ x: mm.x - nv.x * e, y: mm.y - nv.y * e })) continue
      const u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }
      let nn = { x: -u.y, y: u.x }
      const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
      // Maß auf die Seite weg von der Hausmitte
      if ((m.x - mid.x) * nn.x + (m.y - mid.y) * nn.y < 0) nn = { x: -nn.x, y: -nn.y }
      const d = w.thickness / 2 + 10 / k
      const ang = (Math.atan2(u.y, u.x) * 180) / Math.PI
      const up = ang > 90 || ang < -90 ? ang + 180 : ang
      const tp = { x: m.x + nn.x * (d + 4 / k), y: m.y + nn.y * (d + 4 / k) }
      out.push(`<text transform="translate(${X(tp.x)} ${Y(tp.y)}) rotate(${n(up)})" font-size="9" fill="#6f6a63" text-anchor="middle" dominant-baseline="middle">${esc(formatLength(len))}</text>`)
    }
  }

  // Raumnamen und Flächen
  for (const r of floor.rooms) {
    const c = labelPoint(r.polygon)
    out.push(`<text x="${X(c.x)}" y="${Y(c.y) - 3}" font-size="12" font-weight="700" fill="#1e1c19" text-anchor="middle" stroke="#faf7f2" stroke-width="3" paint-order="stroke">${esc(r.name)}</text>`)
    out.push(`<text x="${X(c.x)}" y="${Y(c.y) + 11}" font-size="10" fill="#6f6a63" text-anchor="middle" stroke="#faf7f2" stroke-width="3" paint-order="stroke">${esc(formatArea(polygonArea(r.polygon)))}</text>`)
  }

  // Kopf: Titel, Etage, Fläche, Maßstab
  // Außenbereiche (Garten, Terrasse) zählen nicht zur Wohnfläche
  const total = floor.rooms.filter((r) => !r.outdoor).reduce((s, r) => s + polygonArea(r.polygon), 0)
  out.push(`<text x="${M}" y="${M + 18}" font-size="20" font-weight="700" fill="#1e1c19">${esc(opts.title)}</text>`)
  out.push(`<text x="${M}" y="${M + 40}" font-size="12" fill="#6f6a63">${esc([floor.name, `${floor.rooms.length} Räume`, `Wohnfläche ${formatArea(total)}`, opts.subtitle].filter(Boolean).join('  ·  '))}</text>`)
  out.push(`<text x="${W - M}" y="${M + 18}" font-size="12" fill="#1e1c19" text-anchor="end">Maßstab 1:${scaleN} (A4 quer)</text>`)
  // Maßstabsbalken 1 m
  const sbx = W - M - k
  out.push(`<g stroke="#1e1c19" stroke-width="1.5"><line x1="${n(sbx)}" y1="${M + 34}" x2="${W - M}" y2="${M + 34}"/><line x1="${n(sbx)}" y1="${M + 30}" x2="${n(sbx)}" y2="${M + 38}"/><line x1="${W - M}" y1="${M + 30}" x2="${W - M}" y2="${M + 38}"/></g>`)
  out.push(`<text x="${n(sbx - 6)}" y="${M + 38}" font-size="10" fill="#1e1c19" text-anchor="end">1 m</text>`)
  out.push(`<line x1="${M}" y1="${M + HD - 8}" x2="${W - M}" y2="${M + HD - 8}" stroke="#ddd7ce"/>`)
  out.push(`<text x="${W - M}" y="${H - M / 2}" font-size="9" fill="#9c9890" text-anchor="end">Erstellt mit Raumplaner · Maße in Wandmitte gemessen</text>`)
  out.push('</svg>')
  return { svg: out.join('\n'), scale: scaleN }
}
