import * as THREE from 'three'
import type { Tone } from '../../core/catalog'

/**
 * Materialien für die moderne 3D-Ansicht. Texturen werden im Browser gezeichnet (keine Downloads,
 * funktioniert offline). Eine Texturkachel entspricht TILE Metern, die UVs der Böden sind in Metern.
 */

export interface Finish {
  color: string
  roughness: number
  metalness?: number
  /** Leuchtet selbst (Lampenschirme) */
  emissive?: string
  emissiveIntensity?: number
  opacity?: number
  /** Kanten abrunden (Polster, Matratzen) */
  rounded?: boolean
  /** Feine Oberflächenstruktur: Stoffgewebe (Polster, Teppich, Bettwäsche) oder Putz (Wände) */
  grain?: 'fabric' | 'plaster'
}

const WOOD = { color: '#b79a7c', roughness: 0.55 }
const OAK_LIGHT = { color: '#d6c4a8', roughness: 0.6 }
const BLACK = { color: '#2b2b2e', roughness: 0.45, metalness: 0.2 }
const WHITE_LACQUER = { color: '#f3f1ed', roughness: 0.32 }
const CERAMIC = { color: '#fbfbf9', roughness: 0.12 }
const SHADE: Finish = { color: '#fbf3e3', roughness: 0.8, emissive: '#ffd9a0', emissiveIntensity: 0.9 }
const GLASS: Finish = { color: '#dfe9f1', roughness: 0.04, metalness: 0.9, opacity: 0.9 }
const ACCENTS = ['#5b7a8c', '#b5653f', '#7d8a5a', '#c9a45c', '#8b5e6e']

/** Farbe und Oberfläche je Möbelform und Materialrolle */
const PALETTE: Record<string, Partial<Record<Tone, Finish>>> = {
  sofa: { base: { color: '#8d939a', roughness: 0.95, grain: 'fabric' }, soft: { color: '#a3a8ae', roughness: 1, rounded: true, grain: 'fabric' }, dark: { color: '#7b8188', roughness: 0.95, rounded: true, grain: 'fabric' } },
  armchair: { base: { color: '#b98a5e', roughness: 0.7 }, soft: { color: '#c99a6c', roughness: 0.75, rounded: true, grain: 'fabric' }, dark: { color: '#a77a50', roughness: 0.7, rounded: true, grain: 'fabric' } },
  bed: { base: OAK_LIGHT, soft: { color: '#f6f3ee', roughness: 1, rounded: true, grain: 'fabric' }, dark: { color: '#7f8d99', roughness: 0.95, rounded: true, grain: 'fabric' } },
  table: { soft: WOOD, dark: BLACK },
  desk: { soft: OAK_LIGHT, dark: BLACK },
  'round-table': { soft: WOOD, dark: BLACK },
  chair: { soft: { color: '#d9cdbd', roughness: 0.9, rounded: true, grain: 'fabric' }, dark: BLACK, base: WOOD },
  shelf: { base: WOOD, soft: WOOD, dark: { color: '#ece6dc', roughness: 0.9 } },
  wardrobe: { base: WHITE_LACQUER, soft: { color: '#f7f5f1', roughness: 0.3 } },
  sideboard: { base: WOOD, soft: WOOD, dark: BLACK },
  tv: { dark: { color: '#121214', roughness: 0.2, metalness: 0.3 } },
  'tv-wall': { dark: { color: '#121214', roughness: 0.15, metalness: 0.4 } },
  rug: { soft: { color: '#d8cfbf', roughness: 1, grain: 'fabric' } },
  lamp: { dark: BLACK, light: SHADE },
  pendant: { dark: BLACK, light: { ...SHADE, color: '#2e3a3a', emissiveIntensity: 0.25 } },
  'bedside-lamp': { base: CERAMIC, light: SHADE },
  'desk-lamp': { dark: BLACK, light: SHADE },
  counter: { base: WHITE_LACQUER, soft: { color: '#3a3a3c', roughness: 0.35 }, dark: BLACK },
  stove: { base: WHITE_LACQUER, dark: { color: '#151517', roughness: 0.1, metalness: 0.3 }, soft: { color: '#3c3c3e', roughness: 0.5 } },
  'kitchen-sink': { base: WHITE_LACQUER, soft: { color: '#3a3a3c', roughness: 0.35 }, dark: { color: '#b9bcc0', roughness: 0.2, metalness: 0.8 } },
  tall: { base: { color: '#e9eaeb', roughness: 0.25, metalness: 0.2 }, soft: { color: '#eef0f1', roughness: 0.2, metalness: 0.2 } },
  'wall-cabinet': { base: WHITE_LACQUER },
  bathtub: { base: CERAMIC, dark: CERAMIC },
  shower: { soft: { color: '#e9eef2', roughness: 0.05, metalness: 0.6, opacity: 0.35 } },
  toilet: { base: CERAMIC, soft: CERAMIC },
  washbasin: { base: CERAMIC, soft: CERAMIC },
  plant: { dark: { color: '#c9b49a', roughness: 0.8 }, soft: { color: '#58834f', roughness: 0.9 } },
  'table-plant': { base: CERAMIC, accent: { color: '#5f8f55', roughness: 0.9 } },
  curtain: { soft: { color: '#efe8dc', roughness: 1, grain: 'fabric' }, dark: BLACK },
  art: { dark: { color: '#2f2f31', roughness: 0.5 }, accent: { color: '#c7a27c', roughness: 0.8 } },
  monitor: { dark: { color: '#1a1a1c', roughness: 0.25, metalness: 0.3 } },
  mirror: { glass: GLASS },
}

const DEFAULT: Record<Tone, Finish> = {
  base: { color: '#d6cbbd', roughness: 0.8 },
  soft: { color: '#efe9e0', roughness: 0.85 },
  dark: { color: '#8f8576', roughness: 0.7 },
  accent: { color: ACCENTS[0], roughness: 0.8 },
  glass: GLASS,
  light: SHADE,
}

/** Oberfläche eines Möbelteils. index streut die Akzentfarben (z. B. Buchrücken). */
export function finishFor(shape: string, tone: Tone, index = 0): Finish {
  if (tone === 'accent' && shape === 'shelf') return { color: ACCENTS[index % ACCENTS.length], roughness: 0.85 }
  return PALETTE[shape]?.[tone] ?? DEFAULT[tone]
}

export const SURFACES = {
  wall: { color: '#f3f0eb', roughness: 0.92, grain: 'plaster' } as Finish,
  ceiling: { color: '#fbfaf8', roughness: 0.95 },
  baseboard: { color: '#fbfaf8', roughness: 0.4 },
  frame: { color: '#f7f7f5', roughness: 0.35 },
  door: { color: '#f5f3ef', roughness: 0.35 },
  handle: { color: '#9a9ea3', roughness: 0.25, metalness: 0.9 },
  glass: { color: '#cfe3f2', roughness: 0.03, metalness: 0.1, opacity: 0.18 },
  ground: { color: '#e7e2da', roughness: 1 },
} as const

export const TILE = 1.2

let woodTex: THREE.Texture | null = null
let tileTex: THREE.Texture | null = null

function canvasTexture(draw: (g: CanvasRenderingContext2D, s: number) => void, size = 1024): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  draw(g, size)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / TILE, 1 / TILE)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Eichendielen: 6 Dielen pro Kachel, versetzte Stöße, feine Maserung */
export function woodTexture(): THREE.Texture {
  if (woodTex) return woodTex
  woodTex = canvasTexture((g, s) => {
    const rows = 6
    const rh = s / rows
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let r = 0; r < rows; r++) {
      const offset = rnd() * s
      for (let k = -1; k < 2; k++) {
        const x0 = offset + k * s * 0.9
        const shade = 0.9 + rnd() * 0.18
        const base = [192 * shade, 163 * shade, 130 * shade]
        g.fillStyle = `rgb(${base.map((v) => Math.round(v)).join(',')})`
        g.fillRect(x0, r * rh, s * 0.9, rh)
        // Maserung
        for (let i = 0; i < 26; i++) {
          const y = r * rh + rnd() * rh
          g.strokeStyle = `rgba(90,60,30,${0.05 + rnd() * 0.08})`
          g.lineWidth = 1 + rnd() * 2
          g.beginPath()
          g.moveTo(x0, y)
          g.bezierCurveTo(x0 + s * 0.3, y + (rnd() - 0.5) * 8, x0 + s * 0.6, y + (rnd() - 0.5) * 8, x0 + s * 0.9, y)
          g.stroke()
        }
        g.fillStyle = 'rgba(60,40,20,0.35)'
        g.fillRect(x0, r * rh, 2, rh)
      }
      g.fillStyle = 'rgba(60,40,20,0.3)'
      g.fillRect(0, r * rh, s, 2)
    }
  })
  return woodTex
}

/** Helle Fliesen 30 × 60 cm mit Fugen */
export function tileTexture(): THREE.Texture {
  if (tileTex) return tileTex
  tileTex = canvasTexture((g, s) => {
    g.fillStyle = '#d9d6d0'
    g.fillRect(0, 0, s, s)
    const cols = 2
    const rows = 4
    let seed = 3
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const v = 226 + Math.round(rnd() * 10)
        g.fillStyle = `rgb(${v},${v - 2},${v - 6})`
        g.fillRect((c * s) / cols + 3, (r * s) / rows + 3, s / cols - 6, s / rows - 6)
      }
  })
  return tileTex
}

let fabricTex: THREE.Texture | null = null
let plasterTex: THREE.Texture | null = null

/** Graustufen-Struktur, die die Grundfarbe nur leicht abdunkelt (Farbe bleibt die des Materials) */
function grainTexture(draw: (g: CanvasRenderingContext2D, s: number, rnd: () => number) => void, size: number, repeat: number): THREE.Texture {
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const t = canvasTexture((g, s) => draw(g, s, rnd), size)
  t.repeat.set(repeat, repeat)
  return t
}

/** Stoff: feines Gewebe aus Kett- und Schussfäden mit leichter Unruhe, wirkt auf Polstern und Vorhängen textil statt glatt */
export function fabricTexture(): THREE.Texture {
  fabricTex ??= grainTexture(
    (g, s, rnd) => {
      g.fillStyle = '#f2f2f2'
      g.fillRect(0, 0, s, s)
      const step = s / 64
      for (let i = 0; i < 64; i++) {
        g.fillStyle = `rgba(0,0,0,${0.035 + rnd() * 0.04})`
        g.fillRect(0, i * step, s, step * 0.45)
        g.fillStyle = `rgba(0,0,0,${0.025 + rnd() * 0.035})`
        g.fillRect(i * step, 0, step * 0.45, s)
      }
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${rnd() * 0.05})`
        g.fillRect(rnd() * s, rnd() * s, step * 2, step * 0.6)
      }
    },
    256,
    4,
  )
  return fabricTex
}

/** Wandputz: sehr leichte, großflächige Wolken, damit Wände nicht wie Plastik wirken */
export function plasterTexture(): THREE.Texture {
  plasterTex ??= grainTexture(
    (g, s, rnd) => {
      g.fillStyle = '#f7f7f7'
      g.fillRect(0, 0, s, s)
      for (let i = 0; i < 700; i++) {
        const x = rnd() * s
        const y = rnd() * s
        const r = 4 + rnd() * 22
        const grd = g.createRadialGradient(x, y, 0, x, y, r)
        const dark = rnd() > 0.45
        grd.addColorStop(0, `rgba(${dark ? '0,0,0' : '255,255,255'},${0.008 + rnd() * 0.012})`)
        grd.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = grd
        g.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
    },
    512,
    3,
  )
  return plasterTex
}

/** Bodenbelag nach Raumname: Bad, WC, Küche, Flur gefliest, sonst Holz */
export const floorKind = (roomName: string): 'tiles' | 'wood' => (/bad|wc|dusche|küche|kueche|flur|diele|hwr|keller/i.test(roomName) ? 'tiles' : 'wood')

let slatTex: THREE.Texture | null = null

/** Rollladen-Lamellen: helle Profile mit dunkler Fuge, eine Lamelle pro Bildhöhe (repeat.y = Höhe / Lamellenhöhe) */
export function slatTexture(): THREE.Texture {
  if (slatTex) return slatTex
  slatTex = canvasTexture((g, s) => {
    const grd = g.createLinearGradient(0, 0, 0, s)
    grd.addColorStop(0, '#f0eee9')
    grd.addColorStop(0.55, '#dedbd4')
    grd.addColorStop(0.86, '#c9c5bd')
    grd.addColorStop(0.9, '#8f8a82')
    grd.addColorStop(1, '#b9b4ab')
    g.fillStyle = grd
    g.fillRect(0, 0, s, s)
  }, 64)
  slatTex.repeat.set(1, 1)
  return slatTex
}

/** Höhe einer Rollladenlamelle in m */
export const SLAT = 0.045

let glowTex: THREE.Texture | null = null

/** Weicher, runder Lichtschein (Mitte hell, Rand durchsichtig) für Licht auf dem Boden */
export function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.45, 'rgba(255,255,255,.55)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  glowTex = new THREE.CanvasTexture(c)
  glowTex.colorSpace = THREE.SRGBColorSpace
  return glowTex
}

let tvTex: THREE.Texture | null = null

/** Fernsehbild: ruhige Landschaft im Abendlicht (selbst gezeichnet, keine Downloads) */
export function tvTexture(): THREE.Texture {
  if (tvTex) return tvTex
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 288
  const g = c.getContext('2d')!
  const sky = g.createLinearGradient(0, 0, 0, 288)
  sky.addColorStop(0, '#1d3b72')
  sky.addColorStop(0.45, '#6f7fc0')
  sky.addColorStop(0.7, '#f3a26b')
  sky.addColorStop(1, '#f6d38f')
  g.fillStyle = sky
  g.fillRect(0, 0, 512, 288)
  g.fillStyle = '#fff4d6'
  g.beginPath()
  g.arc(330, 190, 26, 0, Math.PI * 2)
  g.fill()
  const hill = (y: number, amp: number, color: string, phase: number) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, 288)
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, y + Math.sin(x / 70 + phase) * amp + Math.sin(x / 23 + phase * 2) * amp * 0.25)
    g.lineTo(512, 288)
    g.fill()
  }
  hill(205, 14, '#4c4f8a', 0.5)
  hill(228, 12, '#2f3767', 2.1)
  hill(252, 10, '#1b2246', 4.0)
  tvTex = new THREE.CanvasTexture(c)
  tvTex.colorSpace = THREE.SRGBColorSpace
  tvTex.wrapS = THREE.MirroredRepeatWrapping
  tvTex.repeat.set(0.85, 1)
  return tvTex
}

let panelTex: THREE.Texture | null = null

/** Bildschirm des Hauspanels: Kacheln für Räume und Geräte wie in der Hauszentrale (selbst gezeichnet) */
export function panelTexture(): THREE.Texture {
  if (panelTex) return panelTex
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 256
  const g = c.getContext('2d')!
  const bg = g.createLinearGradient(0, 0, 384, 256)
  bg.addColorStop(0, '#1c2433')
  bg.addColorStop(1, '#0f141d')
  g.fillStyle = bg
  g.fillRect(0, 0, 384, 256)
  g.fillStyle = '#e9eef7'
  g.font = '600 22px system-ui, sans-serif'
  g.fillText('Zuhause', 20, 36)
  g.fillStyle = '#8ea0bd'
  g.font = '15px system-ui, sans-serif'
  g.fillText('21,5 °C · alles ruhig', 20, 58)
  const tiles: [string, string][] = [
    ['#ffcf6e', 'Licht'],
    ['#7fb3ff', 'Rollläden'],
    ['#6fdc8c', 'Steckdosen'],
    ['#b59bff', 'Fernseher'],
    ['#ffcf6e', 'Szenen'],
    ['#7fb3ff', 'Zeitpläne'],
  ]
  tiles.forEach(([col, label], i) => {
    const x = 20 + (i % 3) * 118
    const y = 78 + Math.floor(i / 3) * 86
    g.fillStyle = '#25304a'
    g.beginPath()
    g.roundRect(x, y, 108, 74, 12)
    g.fill()
    g.fillStyle = col
    g.beginPath()
    g.arc(x + 22, y + 24, 9, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#e9eef7'
    g.font = '600 15px system-ui, sans-serif'
    g.fillText(label, x + 12, y + 60)
  })
  panelTex = new THREE.CanvasTexture(c)
  panelTex.colorSpace = THREE.SRGBColorSpace
  return panelTex
}
