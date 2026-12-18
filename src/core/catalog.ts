import { coplanarClashes } from './zfight'

/**
 * Möbelbibliothek: Vorlagen mit typischen Maßen (m) und eine Bauanleitung aus einfachen Körpern.
 * Dieselben Teile ergeben das 2D-Symbol (Draufsicht) und das 3D-Modell, damit beides immer zusammenpasst.
 * Lokales Koordinatensystem: x = Breite, z = Tiefe (Vorderseite bei +z), y = Höhe ab Fußboden.
 */

/** Materialrolle eines Teils; die 3D-Ansicht macht daraus je nach Möbel Holz, Stoff, Lack, Glas oder Licht */
export type Tone = 'base' | 'soft' | 'dark' | 'accent' | 'glass' | 'light'
export interface Part {
  /** Form des Körpers */
  kind: 'box' | 'cyl' | 'ball' | 'shade'
  /** Mittelpunkt in der Draufsicht relativ zur Möbelmitte */
  x: number
  z: number
  /** Unterkante über Fußboden */
  y: number
  w: number
  d: number
  h: number
  tone: Tone
}

export interface CatalogItem {
  id: string
  name: string
  category: Category
  shape: string
  size: { w: number; d: number; h: number }
}

export const CATEGORIES = ['Wohnen', 'Schlafen', 'Essen', 'Arbeiten', 'Küche', 'Bad', 'Sonstiges'] as const
export type Category = (typeof CATEGORIES)[number]

export const CATALOG: CatalogItem[] = [
  { id: 'sofa-3', name: 'Sofa, 3-Sitzer', category: 'Wohnen', shape: 'sofa', size: { w: 2.1, d: 0.92, h: 0.82 } },
  { id: 'sofa-2', name: 'Sofa, 2-Sitzer', category: 'Wohnen', shape: 'sofa', size: { w: 1.6, d: 0.9, h: 0.82 } },
  { id: 'armchair', name: 'Sessel', category: 'Wohnen', shape: 'armchair', size: { w: 0.85, d: 0.85, h: 0.85 } },
  { id: 'coffee-table', name: 'Couchtisch', category: 'Wohnen', shape: 'table', size: { w: 1.1, d: 0.6, h: 0.42 } },
  { id: 'tv-board', name: 'TV-Lowboard', category: 'Wohnen', shape: 'sideboard', size: { w: 1.8, d: 0.42, h: 0.45 } },
  { id: 'tv', name: 'Fernseher 55"', category: 'Wohnen', shape: 'tv', size: { w: 1.23, d: 0.25, h: 0.78 } },
  { id: 'shelf', name: 'Regal', category: 'Wohnen', shape: 'shelf', size: { w: 0.8, d: 0.35, h: 1.9 } },
  { id: 'rug', name: 'Teppich', category: 'Wohnen', shape: 'rug', size: { w: 2.0, d: 1.4, h: 0.01 } },
  { id: 'floor-lamp', name: 'Stehlampe', category: 'Wohnen', shape: 'lamp', size: { w: 0.35, d: 0.35, h: 1.6 } },
  { id: 'tv-wall', name: 'Fernseher an der Wand', category: 'Wohnen', shape: 'tv-wall', size: { w: 1.23, d: 0.05, h: 1.75 } },
  { id: 'curtain', name: 'Vorhang', category: 'Wohnen', shape: 'curtain', size: { w: 2.0, d: 0.12, h: 2.45 } },
  { id: 'art', name: 'Bild an der Wand', category: 'Wohnen', shape: 'art', size: { w: 0.9, d: 0.04, h: 1.85 } },
  { id: 'pendant', name: 'Pendelleuchte', category: 'Wohnen', shape: 'pendant', size: { w: 0.45, d: 0.45, h: 2.5 } },
  { id: 'table-plant', name: 'Pflanze (auf Möbel)', category: 'Wohnen', shape: 'table-plant', size: { w: 0.28, d: 0.28, h: 0.9 } },

  { id: 'bed-160', name: 'Doppelbett 160 × 200', category: 'Schlafen', shape: 'bed', size: { w: 1.66, d: 2.1, h: 0.95 } },
  { id: 'bed-180', name: 'Doppelbett 180 × 200', category: 'Schlafen', shape: 'bed', size: { w: 1.86, d: 2.1, h: 0.95 } },
  { id: 'bed-90', name: 'Einzelbett 90 × 200', category: 'Schlafen', shape: 'bed', size: { w: 0.96, d: 2.06, h: 0.8 } },
  { id: 'nightstand', name: 'Nachttisch', category: 'Schlafen', shape: 'sideboard', size: { w: 0.45, d: 0.4, h: 0.5 } },
  { id: 'wardrobe-2', name: 'Kleiderschrank, 2-türig', category: 'Schlafen', shape: 'wardrobe', size: { w: 1.0, d: 0.6, h: 2.2 } },
  { id: 'wardrobe-4', name: 'Kleiderschrank, 4-türig', category: 'Schlafen', shape: 'wardrobe', size: { w: 2.0, d: 0.6, h: 2.2 } },
  { id: 'dresser', name: 'Kommode', category: 'Schlafen', shape: 'sideboard', size: { w: 1.2, d: 0.5, h: 0.85 } },
  { id: 'bedside-lamp', name: 'Nachttischlampe', category: 'Schlafen', shape: 'bedside-lamp', size: { w: 0.25, d: 0.25, h: 0.95 } },

  { id: 'dining-table', name: 'Esstisch', category: 'Essen', shape: 'table', size: { w: 1.6, d: 0.9, h: 0.75 } },
  { id: 'round-table', name: 'Runder Tisch', category: 'Essen', shape: 'round-table', size: { w: 1.1, d: 1.1, h: 0.75 } },
  { id: 'chair', name: 'Stuhl', category: 'Essen', shape: 'chair', size: { w: 0.45, d: 0.52, h: 0.9 } },
  { id: 'bench', name: 'Sitzbank', category: 'Essen', shape: 'box', size: { w: 1.4, d: 0.38, h: 0.45 } },

  { id: 'desk', name: 'Schreibtisch', category: 'Arbeiten', shape: 'desk', size: { w: 1.4, d: 0.7, h: 0.75 } },
  { id: 'office-chair', name: 'Bürostuhl', category: 'Arbeiten', shape: 'chair', size: { w: 0.62, d: 0.62, h: 1.1 } },
  { id: 'filing', name: 'Rollcontainer', category: 'Arbeiten', shape: 'box', size: { w: 0.42, d: 0.55, h: 0.6 } },
  { id: 'monitor', name: 'Bildschirm (auf Tisch)', category: 'Arbeiten', shape: 'monitor', size: { w: 0.62, d: 0.2, h: 1.2 } },
  { id: 'desk-lamp', name: 'Schreibtischlampe', category: 'Arbeiten', shape: 'desk-lamp', size: { w: 0.2, d: 0.2, h: 1.2 } },

  { id: 'counter-60', name: 'Unterschrank 60 cm', category: 'Küche', shape: 'counter', size: { w: 0.6, d: 0.6, h: 0.9 } },
  { id: 'counter-240', name: 'Küchenzeile 240 cm', category: 'Küche', shape: 'counter', size: { w: 2.4, d: 0.6, h: 0.9 } },
  { id: 'stove', name: 'Herd mit Kochfeld', category: 'Küche', shape: 'stove', size: { w: 0.6, d: 0.6, h: 0.9 } },
  { id: 'kitchen-sink', name: 'Spüle', category: 'Küche', shape: 'kitchen-sink', size: { w: 0.8, d: 0.6, h: 0.9 } },
  { id: 'fridge', name: 'Kühlschrank', category: 'Küche', shape: 'tall', size: { w: 0.6, d: 0.65, h: 1.85 } },
  { id: 'wall-cabinet', name: 'Hängeschrank', category: 'Küche', shape: 'wall-cabinet', size: { w: 0.6, d: 0.35, h: 2.2 } },

  { id: 'bathtub', name: 'Badewanne', category: 'Bad', shape: 'bathtub', size: { w: 1.7, d: 0.75, h: 0.58 } },
  { id: 'shower', name: 'Dusche 90 × 90', category: 'Bad', shape: 'shower', size: { w: 0.9, d: 0.9, h: 2.0 } },
  { id: 'toilet', name: 'WC', category: 'Bad', shape: 'toilet', size: { w: 0.38, d: 0.6, h: 0.8 } },
  { id: 'washbasin', name: 'Waschtisch', category: 'Bad', shape: 'washbasin', size: { w: 0.6, d: 0.46, h: 0.85 } },
  { id: 'washer', name: 'Waschmaschine', category: 'Bad', shape: 'box', size: { w: 0.6, d: 0.6, h: 0.85 } },
  { id: 'mirror', name: 'Spiegel', category: 'Bad', shape: 'mirror', size: { w: 0.6, d: 0.03, h: 1.85 } },

  { id: 'plant', name: 'Pflanze', category: 'Sonstiges', shape: 'plant', size: { w: 0.5, d: 0.5, h: 1.2 } },
  { id: 'coat-rack', name: 'Garderobenschrank', category: 'Sonstiges', shape: 'wardrobe', size: { w: 1.0, d: 0.38, h: 1.95 } },
  { id: 'box', name: 'Quader (frei)', category: 'Sonstiges', shape: 'box', size: { w: 0.5, d: 0.5, h: 0.5 } },
]

const P = (kind: Part['kind'], x: number, z: number, y: number, w: number, d: number, h: number, tone: Tone = 'base'): Part => ({ kind, x, z, y, w, d, h, tone })

/** Teile eines Möbels in seinem lokalen Koordinatensystem. Unbekannte Formen werden ein Quader. */
export function furnitureParts(shape: string, size: { w: number; d: number; h: number }): Part[] {
  return separateCoplanar(rawParts(shape, size))
}

function rawParts(shape: string, size: { w: number; d: number; h: number }): Part[] {
  const { w, d, h } = size
  const back = -d / 2
  switch (shape) {
    case 'bed': {
      const base = Math.min(0.28, h * 0.35)
      const mat = 0.2
      const head = 0.06
      const pillows = w >= 1.3 ? [-w / 4, w / 4] : [0]
      const pw = w >= 1.3 ? w / 2 - 0.12 : w - 0.2
      return [
        P('box', 0, 0, 0, w, d, base),
        P('box', 0, head / 2, base, w - 0.06, d - head - 0.04, mat, 'soft'),
        P('box', 0, back + head / 2, 0, w, head, h, 'dark'),
        ...pillows.map((x) => P('box', x, back + head + 0.22, base + mat, pw, 0.36, 0.1, 'soft')),
        P('box', 0, d * 0.18, base + mat, w - 0.04, d * 0.55, 0.05, 'soft'),
      ]
    }
    case 'sofa':
    case 'armchair': {
      const arm = Math.min(0.2, w * 0.15)
      const seatH = 0.42
      const backD = Math.min(0.22, d * 0.25)
      const seats = shape === 'armchair' ? 1 : Math.max(2, Math.round((w - 2 * arm) / 0.65))
      const sw = (w - 2 * arm) / seats
      return [
        P('box', 0, 0, 0, w, d, seatH - 0.12),
        ...Array.from({ length: seats }, (_, i) => P('box', -w / 2 + arm + sw * (i + 0.5), backD / 2, seatH - 0.12, sw - 0.02, d - backD - 0.02, 0.14, 'soft')),
        P('box', 0, back + backD / 2, 0, w, backD, h, 'dark'),
        P('box', -w / 2 + arm / 2, 0, 0, arm, d, 0.62),
        P('box', w / 2 - arm / 2, 0, 0, arm, d, 0.62),
      ]
    }
    case 'table':
    case 'desk': {
      const top = 0.04
      const leg = 0.05
      const ix = w / 2 - leg / 2 - 0.04
      const iz = d / 2 - leg / 2 - 0.04
      return [
        P('box', 0, 0, h - top, w, d, top, 'soft'),
        ...[
          [-ix, -iz],
          [ix, -iz],
          [-ix, iz],
          [ix, iz],
        ].map(([x, z]) => P('box', x, z, 0, leg, leg, h - top, 'dark')),
      ]
    }
    case 'round-table':
      return [P('cyl', 0, 0, h - 0.04, w, d, 0.04, 'soft'), P('cyl', 0, 0, 0, 0.1, 0.1, h - 0.04, 'dark'), P('cyl', 0, 0, 0, w * 0.45, d * 0.45, 0.03, 'dark')]
    case 'chair': {
      const seat = 0.46
      const leg = 0.035
      const ix = w / 2 - leg
      const iz = d / 2 - leg
      return [
        ...[
          [-ix, -iz],
          [ix, -iz],
          [-ix, iz],
          [ix, iz],
        ].map(([x, z]) => P('box', x, z, 0, leg, leg, seat - 0.04, 'dark')),
        P('box', 0, 0, seat - 0.04, w, d, 0.05, 'soft'),
        P('box', 0, back + 0.03, seat, w, 0.05, h - seat),
      ]
    }
    case 'shelf': {
      const side = 0.025
      const n = Math.max(2, Math.round(h / 0.38))
      return [
        P('box', -w / 2 + side / 2, 0, 0, side, d, h),
        P('box', w / 2 - side / 2, 0, 0, side, d, h),
        P('box', 0, back + 0.005, 0, w, 0.01, h, 'dark'),
        ...Array.from({ length: n + 1 }, (_, i) => P('box', 0, 0, Math.min(h - side, (i * h) / n), w - 2 * side, d, side, 'soft')),
        // Bücher in wechselnder Höhe und Farbe, nicht in jedem Fach ganz voll
        ...Array.from({ length: n }, (_, i) => {
          const y0 = (i * h) / n + side
          const space = h / n - side - 0.03
          const inner = w - 2 * side - 0.04
          const count = Math.max(2, Math.floor(inner / 0.035) - 4 - (i % 3) * 3)
          return Array.from({ length: count }, (_, j) => {
            const bh = Math.min(space, 0.2 + ((i * 7 + j * 5) % 9) * 0.012)
            const tones: Tone[] = ['accent', 'dark', 'soft', 'accent', 'base']
            return P('box', -inner / 2 + 0.02 + j * 0.035, 0.01, y0, 0.03, d * 0.75, bh, tones[(i + j) % tones.length])
          })
        }).flat(),
      ]
    }
    case 'wardrobe': {
      const doors = Math.max(1, Math.round(w / 0.5))
      const dw = w / doors
      return [P('box', 0, -0.01, 0, w, d - 0.02, h), ...Array.from({ length: doors }, (_, i) => P('box', -w / 2 + dw * (i + 0.5), d / 2 - 0.01, 0.02, dw - 0.006, 0.02, h - 0.04, 'soft'))]
    }
    case 'sideboard':
      return [P('box', 0, 0, 0.06, w, d, h - 0.06), P('box', 0, 0, 0, w - 0.08, d - 0.08, 0.06, 'dark'), P('box', 0, 0, h - 0.02, w + 0.01, d + 0.01, 0.02, 'soft')]
    case 'tv':
      return [P('box', 0, 0, 0, w * 0.35, d, 0.02, 'dark'), P('box', 0, 0, 0.02, 0.06, 0.04, 0.1, 'dark'), P('box', 0, 0, 0.08, w, 0.05, h - 0.08, 'dark')]
    case 'rug':
      return [P('box', 0, 0, 0, w, d, Math.max(0.005, h), 'soft')]
    case 'lamp':
      return [P('cyl', 0, 0, 0, w * 0.8, d * 0.8, 0.03, 'dark'), P('cyl', 0, 0, 0.03, 0.03, 0.03, h - 0.35, 'dark'), P('shade', 0, 0, h - 0.35, w, d, 0.35, 'light')]
    case 'counter':
      return [P('box', 0, -0.02, 0.1, w, d - 0.04, h - 0.14), P('box', 0, -0.06, 0, w, d - 0.12, 0.1, 'dark'), P('box', 0, 0, h - 0.04, w, d, 0.04, 'soft')]
    case 'stove':
      return [
        P('box', 0, -0.02, 0, w, d - 0.04, h - 0.04),
        P('box', 0, 0, h - 0.04, w, d, 0.04, 'dark'),
        ...[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([sx, sz]) => P('cyl', (sx * w) / 4.5, (sz * d) / 4.5, h, w / 4.5, w / 4.5, 0.005, 'soft')),
      ]
    case 'kitchen-sink':
      return [P('box', 0, -0.02, 0, w, d - 0.04, h - 0.04), P('box', 0, 0, h - 0.04, w, d, 0.04, 'soft'), P('box', 0, 0.02, h - 0.02, w * 0.55, d * 0.6, 0.025, 'dark')]
    case 'tall':
      return [P('box', 0, 0, 0, w, d, h), P('box', 0, d / 2 - 0.01, h * 0.62, w - 0.01, 0.02, h * 0.37, 'soft'), P('box', 0, d / 2 - 0.01, 0.02, w - 0.01, 0.02, h * 0.59, 'soft')]
    case 'wall-cabinet': {
      const ch = 0.7
      return [P('box', 0, 0, h - ch, w, d, ch)]
    }
    case 'bathtub': {
      const rim = 0.07
      return [
        P('box', 0, 0, 0, w, d, 0.08, 'dark'),
        P('box', 0, back + rim / 2, 0, w, rim, h),
        P('box', 0, d / 2 - rim / 2, 0, w, rim, h),
        P('box', -w / 2 + rim / 2, 0, 0, rim, d - 2 * rim, h),
        P('box', w / 2 - rim / 2, 0, 0, rim, d - 2 * rim, h),
      ]
    }
    case 'shower':
      return [P('box', 0, 0, 0, w, d, 0.05, 'soft'), P('box', w / 2 - 0.005, 0, 0.05, 0.01, d, h - 0.05, 'soft'), P('box', 0, d / 2 - 0.005, 0.05, w, 0.01, h - 0.05, 'soft')]
    case 'toilet':
      return [P('box', 0, back + 0.09, 0.35, w, 0.18, h - 0.35), P('box', 0, 0.06, 0, w * 0.85, d - 0.12, 0.4, 'soft'), P('box', 0, 0.08, 0.4, w * 0.9, d - 0.18, 0.03)]
    case 'washbasin':
      return [P('box', 0, 0, h - 0.18, w, d, 0.18, 'soft'), P('box', 0, back + 0.08, 0, 0.18, 0.12, h - 0.18)]
    case 'tv-wall':
      return [P('box', 0, 0, h - 0.72, w, d, 0.72, 'dark')]
    case 'curtain': {
      const pw = Math.min(0.45, w / 3)
      return [
        P('cyl', 0, 0, h - 0.03, w, 0.025, 0.025, 'dark'),
        P('box', -w / 2 + pw / 2, 0, 0.02, pw, d * 0.6, h - 0.06, 'soft'),
        P('box', w / 2 - pw / 2, 0, 0.02, pw, d * 0.6, h - 0.06, 'soft'),
      ]
    }
    case 'art': {
      const ah = Math.min(0.7, h * 0.4)
      return [P('box', 0, 0, h - ah, w, d, ah, 'dark'), P('box', 0, d / 2 - 0.005, h - ah + 0.04, w - 0.08, 0.01, ah - 0.08, 'accent')]
    }
    case 'pendant':
      return [P('cyl', 0, 0, h - 0.75, 0.01, 0.01, 0.75, 'dark'), P('shade', 0, 0, h - 1.0, w, d, 0.25, 'light')]
    case 'table-plant':
      return [P('cyl', 0, 0, h - 0.42, w * 0.6, d * 0.6, 0.14, 'base'), P('ball', 0, 0, h - 0.28, w, d, 0.28, 'accent')]
    case 'bedside-lamp':
      return [P('cyl', 0, 0, h - 0.42, 0.12, 0.12, 0.22, 'base'), P('shade', 0, 0, h - 0.2, w, d, 0.2, 'light')]
    case 'monitor':
      return [P('box', 0, 0, h - 0.45, 0.22, 0.16, 0.01, 'dark'), P('box', 0, -0.05, h - 0.45, 0.04, 0.03, 0.12, 'dark'), P('box', 0, -0.02, h - 0.36, w, 0.03, 0.36, 'dark')]
    case 'desk-lamp':
      return [P('cyl', 0, 0, h - 0.45, 0.15, 0.15, 0.02, 'dark'), P('cyl', 0, 0, h - 0.43, 0.015, 0.015, 0.33, 'dark'), P('shade', 0, 0, h - 0.12, w * 0.7, d * 0.7, 0.12, 'light')]
    case 'mirror':
      return [P('box', 0, 0, h - 0.8, w, d, 0.8, 'glass')]
    case 'plant':
      {
      // Topf und eine buschige Krone aus drei Kugeln
      const pot = Math.min(0.35, h * 0.3)
      const fh = h - pot
      return [
        P('cyl', 0, 0, 0, w * 0.6, d * 0.6, pot, 'dark'),
        P('ball', 0, 0, pot, w * 0.85, d * 0.85, fh * 0.7, 'soft'),
        P('ball', -w * 0.18, d * 0.1, pot + fh * 0.35, w * 0.6, d * 0.6, fh * 0.55, 'soft'),
        P('ball', w * 0.16, -d * 0.12, pot + fh * 0.45, w * 0.55, d * 0.55, fh * 0.55, 'soft'),
      ]
    }
    default:
      return [P('box', 0, 0, 0, w, d, h)]
  }
}

/** Versatz, um den eine Fläche aus der gemeinsamen Ebene rückt (2 mm, mit bloßem Auge nicht zu sehen) */
export const COPLANAR_GAP = 0.002
/** Bis zu dieser Stärke gilt ein Teil als Platte, die sichtbar vorne liegen soll (Bild im Rahmen, Schranktür) */
const PANEL = 0.021

/**
 * Löst deckungsgleiche Flächen auf, damit nichts flackert (Z-Fighting): Liegen zwei Seiten in derselben Ebene,
 * rückt die des späteren Teils um COPLANAR_GAP. Dünne Platten wandern nach außen (bleiben sichtbar vorn),
 * alle anderen Teile nach innen (verschwinden hinter dem früheren Teil).
 */
export function separateCoplanar(parts: Part[]): Part[] {
  const out = parts.map((p) => ({ ...p }))
  for (let round = 0; round < 3; round++) {
    const clashes = coplanarClashes(out)
    if (!clashes.length) break
    const done = new Set<string>()
    for (const { b, face } of clashes) {
      const key = `${b}${face}`
      if (done.has(key)) continue
      done.add(key)
      const p = out[b]
      const axis = face[1] as 'x' | 'y' | 'z'
      const max = face[0] === '+'
      const size = axis === 'x' ? p.w : axis === 'y' ? p.h : p.d
      const grow = size <= PANEL ? COPLANAR_GAP : -COPLANAR_GAP
      // Die Fläche wandert um grow nach außen; die Gegenseite bleibt stehen
      if (axis === 'y') {
        p.h += grow
        if (!max) p.y -= grow
      } else {
        const shift = (max ? grow : -grow) / 2
        if (axis === 'x') {
          p.w += grow
          p.x += shift
        } else {
          p.d += grow
          p.z += shift
        }
      }
    }
  }
  return out
}

/** Ecken des Möbel-Umrisses in Plankoordinaten (für Treffertest und Kollision). */
export function footprint(position: { x: number; y: number }, rotationDeg: number, w: number, d: number) {
  const a = (rotationDeg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([x, z]) => ({ x: position.x + x * c - z * s, y: position.y + x * s + z * c }))
}
