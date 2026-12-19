import * as THREE from 'three'
import type { Tone } from '../../core/catalog'
import type { FloorSurface, Room } from '../../core/model'

/**
 * Materialien für die moderne 3D-Ansicht, bewusst stilisiert: klare Farbflächen statt echter Holz- oder
 * Stoffstrukturen. Die wenigen Texturen (Dielenfugen, Fliesen) werden im Browser gezeichnet (offline). Eine Texturkachel entspricht TILE Metern, die UVs der Böden sind in Metern.
 */

export interface Finish {
  color: string
  roughness: number
  metalness?: number
  /** Leuchtet selbst (Lampenschirme) */
  emissive?: string
  emissiveIntensity?: number
  opacity?: number
  /** Kanten kräftig abrunden (Polster, Matratzen); alle anderen Teile bekommen eine feine Fase */
  rounded?: boolean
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
  sofa: { base: { color: '#8d939a', roughness: 0.95 }, soft: { color: '#a3a8ae', roughness: 1, rounded: true }, dark: { color: '#7b8188', roughness: 0.95, rounded: true } },
  armchair: { base: { color: '#b98a5e', roughness: 0.7 }, soft: { color: '#c99a6c', roughness: 0.75, rounded: true }, dark: { color: '#a77a50', roughness: 0.7, rounded: true } },
  bed: { base: OAK_LIGHT, soft: { color: '#f6f3ee', roughness: 1, rounded: true }, dark: { color: '#7f8d99', roughness: 0.95, rounded: true } },
  table: { soft: WOOD, dark: BLACK },
  desk: { soft: OAK_LIGHT, dark: BLACK },
  'round-table': { soft: WOOD, dark: BLACK },
  chair: { soft: { color: '#d9cdbd', roughness: 0.9, rounded: true }, dark: BLACK, base: WOOD },
  shelf: { base: WOOD, soft: WOOD, dark: { color: '#ece6dc', roughness: 0.9 } },
  wardrobe: { base: WHITE_LACQUER, soft: { color: '#f7f5f1', roughness: 0.3 } },
  sideboard: { base: WOOD, soft: WOOD, dark: BLACK },
  tv: { dark: { color: '#121214', roughness: 0.2, metalness: 0.3 } },
  'tv-wall': { dark: { color: '#121214', roughness: 0.15, metalness: 0.4 } },
  rug: { soft: { color: '#d8cfbf', roughness: 1 } },
  lamp: { dark: BLACK, light: SHADE },
  pendant: { dark: BLACK, light: { ...SHADE, color: '#2e3a3a', emissiveIntensity: 0.6 } },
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
  curtain: { soft: { color: '#efe8dc', roughness: 1 }, dark: BLACK },
  art: { dark: { color: '#2f2f31', roughness: 0.5 }, accent: { color: '#c7a27c', roughness: 0.8 } },
  monitor: { dark: { color: '#1a1a1c', roughness: 0.25, metalness: 0.3 } },
  mirror: { glass: GLASS },
  railing: { dark: { color: '#5d636c', roughness: 0.4, metalness: 0.6 }, accent: { color: '#2f80ed', roughness: 0.4 }, glass: { color: '#dff0fb', roughness: 0.04, metalness: 0.1, opacity: 0.28 } },
  path: { soft: { color: '#d8d2c6', roughness: 0.95, rounded: true } },
  'sun-lounger': { base: { color: '#b98a5e', roughness: 0.6 }, soft: { color: '#f7f3ea', roughness: 0.95, rounded: true } },
  'outdoor-sofa': { base: { color: '#b98a5e', roughness: 0.6 }, soft: { color: '#f4efe6', roughness: 1, rounded: true }, dark: { color: '#5fb7c9', roughness: 1, rounded: true } },
  'garden-table': { soft: { color: '#c79a6b', roughness: 0.6 }, dark: { color: '#9c7149', roughness: 0.6 } },
  'garden-chair': { soft: { color: '#ffb703', roughness: 0.9, rounded: true }, dark: { color: '#9c7149', roughness: 0.6 }, base: { color: '#c79a6b', roughness: 0.6 } },
  bbq: { dark: { color: '#2b2b2e', roughness: 0.4, metalness: 0.4 }, base: { color: '#c0c4c9', roughness: 0.3, metalness: 0.8 } },
  'garden-lamp': { dark: { color: '#33363b', roughness: 0.5, metalness: 0.4 }, light: { ...SHADE, color: '#fff7e6' } },
  fence: { soft: { color: '#fbfaf6', roughness: 0.7 }, base: { color: '#e9e4da', roughness: 0.7 } },
  'cinema-screen': { base: { color: '#151517', roughness: 0.6 }, dark: { color: '#f4f4f2', roughness: 0.9 } },
  'cinema-seat': { soft: { color: '#b3202c', roughness: 1, rounded: true }, base: { color: '#2a2a2e', roughness: 0.7, rounded: true }, dark: { color: '#3b2230', roughness: 1 } },
  'acoustic-panel': { soft: { color: '#3d5a80', roughness: 1, rounded: true } },
  beanbag: { soft: { color: '#ffb703', roughness: 1 } },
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
  if (shape.startsWith('art-')) return PALETTE.art[tone] ?? DEFAULT[tone]
  return PALETTE[shape]?.[tone] ?? DEFAULT[tone]
}

export const SURFACES = {
  wall: { color: '#f3f0eb', roughness: 0.92 } as Finish,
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

/** Dielenboden, bewusst stilisiert: flache Farbtöne je Diele und feine Fugen, keine Holzmaserung */
export function woodTexture(): THREE.Texture {
  if (woodTex) return woodTex
  woodTex = canvasTexture((g, s) => {
    const rows = 6
    const rh = s / rows
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    g.fillStyle = '#a88d70'
    g.fillRect(0, 0, s, s)
    for (let r = 0; r < rows; r++) {
      const offset = rnd() * s
      for (let k = -1; k < 2; k++) {
        const x0 = offset + k * s * 0.9
        const shade = 0.94 + rnd() * 0.08
        g.fillStyle = `rgb(${[196, 170, 140].map((v) => Math.round(v * shade)).join(',')})`
        g.fillRect(x0 + 1.5, r * rh + 1.5, s * 0.9 - 3, rh - 3)
      }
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

/** Bodenbelag nach Raumname: Bad, WC, Küche, Flur gefliest, sonst Holz */
export const floorKind = (roomName: string): 'tiles' | 'wood' => (/bad|wc|dusche|küche|kueche|flur|diele|hwr|keller/i.test(roomName) ? 'tiles' : 'wood')

/** Bodenbelag eines Raums: ausdrücklich gewählt, sonst nach Name */
export const surfaceOf = (room: Room): FloorSurface => room.surface ?? floorKind(room.name)

const surfaceTex = new Map<string, THREE.Texture>()
function cached(key: string, make: () => THREE.Texture) {
  let t = surfaceTex.get(key)
  if (!t) {
    t = make()
    surfaceTex.set(key, t)
  }
  return t
}

/** Rasen, stilisiert: zwei Grüntöne in breiten Mähstreifen und ein paar hellere Halme */
export const grassTexture = () =>
  cached('grass', () =>
    canvasTexture((g, s) => {
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? '#86bd5e' : '#7bb355'
        g.fillRect(0, (i * s) / 6, s, s / 6)
      }
      let seed = 11
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      for (let i = 0; i < 900; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(160,210,110,.55)' : 'rgba(80,140,60,.45)'
        g.fillRect(rnd() * s, rnd() * s, 3, 9)
      }
    }, 512),
  )

/** Steinplatten 60 × 60 cm, leicht unterschiedliche Grautöne */
export const stoneTexture = () =>
  cached('stone', () =>
    canvasTexture((g, s) => {
      g.fillStyle = '#b9b3a8'
      g.fillRect(0, 0, s, s)
      let seed = 5
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      const n = 2
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          const v = 214 + Math.round(rnd() * 14)
          g.fillStyle = `rgb(${v},${v - 4},${v - 12})`
          g.fillRect((c * s) / n + 4, (r * s) / n + 4, s / n - 8, s / n - 8)
        }
    }, 512),
  )

/** Holzdeck: graubraune Dielen mit deutlichen Fugen */
export const deckTexture = () =>
  cached('deck', () =>
    canvasTexture((g, s) => {
      g.fillStyle = '#6e5440'
      g.fillRect(0, 0, s, s)
      const rows = 8
      let seed = 9
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      for (let r = 0; r < rows; r++) {
        const shade = 0.92 + rnd() * 0.12
        g.fillStyle = `rgb(${[178, 140, 106].map((v) => Math.round(v * shade)).join(',')})`
        g.fillRect(0, (r * s) / rows + 3, s, s / rows - 6)
      }
    }, 512),
  )

/** Teppich: fast einfarbig, ganz feines Muster */
export const carpetTexture = () =>
  cached('carpet', () =>
    canvasTexture((g, s) => {
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, s, s)
      let seed = 3
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      for (let i = 0; i < 2500; i++) {
        g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.04})`
        g.fillRect(rnd() * s, rnd() * s, 2, 2)
      }
    }, 256),
  )

/** Sternenhimmel für die Kinodecke: viele kleine Lichtpunkte (als Leuchtbild) */
export const starTexture = () =>
  cached('stars', () => {
    const t = canvasTexture((g, s) => {
      g.fillStyle = '#000000'
      g.fillRect(0, 0, s, s)
      let seed = 21
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      for (let i = 0; i < 140; i++) {
        const r = rnd() < 0.12 ? 2.6 : 1.3
        g.fillStyle = rnd() > 0.8 ? '#cfe3ff' : '#fff6dc'
        g.beginPath()
        g.arc(rnd() * s, rnd() * s, r, 0, Math.PI * 2)
        g.fill()
      }
    }, 512)
    t.repeat.set(1 / 2.5, 1 / 2.5)
    return t
  })

/** Dachziegel stilisiert: Reihen mit hellerer Oberkante; eine Kachel = 1 m */
export const roofTexture = () =>
  cached('roof', () => {
    const t = canvasTexture((g, s) => {
      const rows = 4
      for (let r = 0; r < rows; r++) {
        const y = (r * s) / rows
        g.fillStyle = '#ffffff'
        g.fillRect(0, y, s, s / rows)
        g.fillStyle = 'rgba(0,0,0,.16)'
        g.fillRect(0, y + s / rows - 10, s, 10)
        g.fillStyle = 'rgba(0,0,0,.08)'
        for (let c = 0; c < 6; c++) g.fillRect(((c + (r % 2) * 0.5) * s) / 6, y, 3, s / rows)
      }
    }, 256)
    t.repeat.set(1, 1)
    return t
  })

export const CARPET = '#8c2f39'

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

let desktopTex: THREE.Texture | null = null

/**
 * Computer-Desktop für den Bildschirm im Arbeitszimmer, im Stil von Windows: blaues Hintergrundbild mit
 * Lichtschleier, Symbole links, ein offenes Fenster und die Taskleiste mit Startknopf, Suche und Uhr (selbst gezeichnet).
 */
export function desktopTexture(): THREE.Texture {
  if (desktopTex) return desktopTex
  const W = 640
  const H = 372
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  // Hintergrund: tiefes Blau mit hellem Schleier in der Mitte
  const bg = g.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#0b2a6f')
  bg.addColorStop(0.55, '#1d5fd1')
  bg.addColorStop(1, '#0a1f57')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  const glow = g.createRadialGradient(W * 0.55, H * 0.5, 10, W * 0.55, H * 0.5, W * 0.45)
  glow.addColorStop(0, 'rgba(160, 215, 255, 0.85)')
  glow.addColorStop(0.35, 'rgba(90, 160, 255, 0.35)')
  glow.addColorStop(1, 'rgba(20, 60, 160, 0)')
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)
  // Weiche Bänder wie Blütenblätter
  g.globalAlpha = 0.28
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i % 2 ? '#8fd0ff' : '#ffffff'
    g.beginPath()
    g.ellipse(W * 0.55, H * 0.5, 190 - i * 22, 46 - i * 5, (i * Math.PI) / 5, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
  // Symbole links: Papierkorb, Ordner, Browser
  const icon = (y: number, color: string, label: string) => {
    g.fillStyle = color
    g.beginPath()
    g.roundRect(18, y, 30, 26, 4)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.9)'
    g.font = '11px system-ui, sans-serif'
    g.textAlign = 'center'
    g.fillText(label, 33, y + 40)
    g.textAlign = 'left'
  }
  icon(16, '#d9e4f2', 'Papierkorb')
  icon(70, '#ffc83d', 'Dokumente')
  icon(124, '#36a3f7', 'Browser')
  icon(178, '#ffc83d', 'Raumplan')
  // Offenes Fenster mit Titelleiste
  g.fillStyle = 'rgba(0,0,0,0.25)'
  g.beginPath()
  g.roundRect(172, 66, 300, 190, 10)
  g.fill()
  g.fillStyle = '#f3f5f9'
  g.beginPath()
  g.roundRect(168, 60, 300, 190, 10)
  g.fill()
  g.fillStyle = '#e4e9f2'
  g.beginPath()
  g.roundRect(168, 60, 300, 28, [10, 10, 0, 0])
  g.fill()
  g.fillStyle = '#1f2937'
  g.font = '600 12px system-ui, sans-serif'
  g.fillText('Dokumente', 180, 79)
  g.fillStyle = '#6b7280'
  g.fillText('—   ▢   ✕', 404, 79)
  // Ordnerinhalt: kleine Kacheln
  for (let i = 0; i < 8; i++) {
    const x = 184 + (i % 4) * 70
    const y = 102 + Math.floor(i / 4) * 70
    g.fillStyle = i % 3 === 0 ? '#ffc83d' : i % 3 === 1 ? '#5aa7f2' : '#7ccf8a'
    g.beginPath()
    g.roundRect(x + 10, y, 36, 30, 4)
    g.fill()
    g.fillStyle = '#4b5563'
    g.fillRect(x + 6, y + 38, 44, 5)
  }
  // Taskleiste unten, Symbole mittig
  g.fillStyle = 'rgba(232, 238, 248, 0.92)'
  g.fillRect(0, H - 34, W, 34)
  const mid = W / 2 - 92
  // Startknopf: vier blaue Kacheln
  g.fillStyle = '#1a73e8'
  for (const [dx, dy] of [[0, 0], [9, 0], [0, 9], [9, 9]]) g.fillRect(mid + dx, H - 26 + dy, 8, 8)
  // Suchfeld
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.roundRect(mid + 28, H - 27, 74, 20, 10)
  g.fill()
  g.fillStyle = '#6b7280'
  g.font = '11px system-ui, sans-serif'
  g.fillText('Suche', mid + 46, H - 13)
  // Programme
  ;['#ffc83d', '#36a3f7', '#2fb36b', '#e8553f', '#8b5cf6'].forEach((col, i) => {
    g.fillStyle = col
    g.beginPath()
    g.roundRect(mid + 112 + i * 26, H - 27, 18, 18, 4)
    g.fill()
  })
  // Uhr und Datum rechts
  g.fillStyle = '#1f2937'
  g.font = '11px system-ui, sans-serif'
  g.textAlign = 'right'
  g.fillText('18:30', W - 12, H - 20)
  g.fillText('18.12.2026', W - 12, H - 7)
  g.textAlign = 'left'
  desktopTex = new THREE.CanvasTexture(c)
  desktopTex.colorSpace = THREE.SRGBColorSpace
  desktopTex.anisotropy = 4
  return desktopTex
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
