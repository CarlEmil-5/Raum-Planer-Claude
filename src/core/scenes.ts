import { type Controllable, type DeviceAction, type DeviceKind, type DeviceState } from './devices'
import { hubFloors } from './hub'
import type { Home } from './model'

/**
 * Szenen: ein Tippen stellt mehrere Geräte auf einmal, z. B. „Filmabend“ dimmt das Licht im Raum mit dem Fernseher
 * und fährt dort die Rollläden runter. Die Szenen sind fest vorgegeben und passen sich an die Geräte im Haus an.
 */

export type SceneId = 'morning' | 'movie' | 'night' | 'away'

export interface Scene {
  id: SceneId
  label: string
  /** Symbolname aus app/icons */
  icon: string
  hint: string
}

export const SCENES: readonly Scene[] = [
  { id: 'morning', label: 'Guten Morgen', icon: 'sun', hint: 'Rollläden hoch, Licht aus, Heizung auf 21 °C' },
  { id: 'movie', label: 'Filmabend', icon: 'tv', hint: 'Licht beim Fernseher gedimmt, Rollläden dort runter, Fernseher an' },
  { id: 'night', label: 'Gute Nacht', icon: 'moon', hint: 'Alles aus, Rollläden runter, Heizung auf 18 °C' },
  { id: 'away', label: 'Abwesend', icon: 'door', hint: 'Alles aus, Rollläden runter, Heizung auf 17 °C' },
]

export interface SceneStep {
  item: Controllable
  action: DeviceAction
}

/** Gedimmte Helligkeit beim Filmabend in % */
export const MOVIE_BRIGHTNESS = 20

const off: DeviceAction = { type: 'turn_off' }

/** Befehle einer Szene für das ganze Haus. Melder bleiben unberührt. */
export function sceneSteps(home: Home, id: SceneId): SceneStep[] {
  const steps: SceneStep[] = []
  for (const floor of hubFloors(home))
    for (const room of floor.rooms) {
      // Der PC-Bildschirm ist kein Fernseher: beim Filmabend bleibt er, wie er ist
      const pc = (d: (typeof room.devices)[number]) => 'shape' in d.item && d.item.shape === 'monitor'
      const hasTv = room.devices.some((d) => d.kind === 'media' && !pc(d))
      for (const d of room.devices) {
        if (id === 'movie' && pc(d)) continue
        const a = sceneAction(id, d.kind, hasTv)
        if (a) steps.push({ item: d.item, action: a })
      }
    }
  return steps
}

function sceneAction(id: SceneId, kind: DeviceKind, roomHasTv: boolean): DeviceAction | undefined {
  const heat = (value: number): DeviceAction | undefined => (kind === 'heater' ? { type: 'set_temperature', value } : kind === 'ac' ? off : undefined)
  switch (id) {
    case 'morning':
      if (kind === 'cover') return { type: 'open' }
      if (kind === 'light') return off
      return heat(21)
    case 'movie':
      if (!roomHasTv) return kind === 'light' ? off : undefined
      if (kind === 'light') return { type: 'set_brightness', value: MOVIE_BRIGHTNESS }
      if (kind === 'cover') return { type: 'close' }
      if (kind === 'media') return { type: 'turn_on' }
      return undefined
    case 'night':
    case 'away':
      if (kind === 'cover') return { type: 'close' }
      if (kind === 'light' || kind === 'outlet' || kind === 'media') return off
      return heat(id === 'night' ? 18 : 17)
  }
}

/** Ist die Szene gerade umgesetzt? (Alle ihre Befehle ändern nichts mehr) */
export function sceneActive(home: Home, id: SceneId, stateOf: (f: Controllable) => DeviceState | undefined, reduce: (s: DeviceState, a: DeviceAction) => DeviceState): boolean {
  const steps = sceneSteps(home, id)
  if (!steps.length) return false
  return steps.every(({ item, action }) => {
    const s = stateOf(item)
    if (!s) return true
    // Fahrende Rollläden zählen mit ihrem Ziel
    const settled = s.kind === 'cover' && s.target !== null ? { ...s, position: s.target, target: null } : s
    const next = reduce(settled, action)
    return next === settled || JSON.stringify(next) === JSON.stringify(settled)
  })
}
