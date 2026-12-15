import type { DeviceLink, Fixture, Floor, Furniture } from './model'

/**
 * Gerätezustand und Steuerbefehle, unabhängig vom Anbieter.
 * Die Oberfläche spricht nie direkt mit einem Gerät, sondern immer über einen DeviceProvider
 * (Demo jetzt, Home Assistant, HomeKit oder Matter später). So bleibt der Zugriff an einer Stelle
 * und lässt sich auf genau die freigegebenen Geräte begrenzen.
 */

/** outlet = schaltbare Steckdose */
export type DeviceKind = 'light' | 'cover' | 'media' | 'outlet'

export interface LightState {
  kind: 'light'
  on: boolean
  /** Helligkeit 1 bis 100 % (bleibt beim Ausschalten erhalten) */
  brightness: number
}

export interface CoverState {
  kind: 'cover'
  /** 0 = ganz zu, 100 = ganz offen (wie bei Home Assistant) */
  position: number
  /** Ziel, solange der Rollladen fährt, sonst null */
  target: number | null
}

/** Fernseher und andere Mediengeräte: vorerst nur an und aus */
export interface MediaState {
  kind: 'media'
  on: boolean
}

/** Schaltbare Steckdose: an und aus */
export interface OutletState {
  kind: 'outlet'
  on: boolean
}

export type DeviceState = LightState | CoverState | MediaState | OutletState

export type DeviceAction =
  | { type: 'toggle' }
  | { type: 'turn_on' }
  | { type: 'turn_off' }
  | { type: 'set_brightness'; value: number }
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'stop' }
  | { type: 'set_position'; value: number }

export type ProviderId = DeviceLink['provider']

export interface DeviceProvider {
  readonly id: ProviderId
  /** Anzeigename, z. B. „Demo“ */
  readonly label: string
  /** Aktueller Zustand. Gleicher Zustand liefert dasselbe Objekt (für React). */
  get(ref: string, kind: DeviceKind): DeviceState
  send(ref: string, kind: DeviceKind, action: DeviceAction): void | Promise<void>
  /** Meldet jede Zustandsänderung, gibt die Abmeldung zurück */
  subscribe(listener: () => void): () => void
  /** Zählt bei jeder Änderung hoch, damit Ansichten günstig neu rechnen können */
  readonly version: number
  /** Nur Demo: Anfangszustand setzen, solange das Gerät noch nie geschaltet wurde */
  seed?(ref: string, state: DeviceState): void
}

/** Rollladen fährt in dieser Zeit ganz auf oder zu (s) */
export const COVER_TRAVEL_S = 6

/** Gerät hinter einem Schalter (Licht, Rollladen, Steckdose) oder einem Möbel (Fernseher) */
export type Controllable = Fixture | Furniture

export const isFixture = (f: Controllable): f is Fixture => 'kind' in f

export const deviceKindOf = (f: Controllable): DeviceKind => (isFixture(f) ? (f.kind === 'blind' ? 'cover' : f.kind === 'socket' ? 'outlet' : 'light') : 'media')

export function defaultState(kind: DeviceKind): DeviceState {
  if (kind === 'cover') return { kind, position: 100, target: null }
  if (kind === 'media' || kind === 'outlet') return { kind, on: false }
  return { kind, on: false, brightness: 80 }
}

const clampPct = (v: number, min = 0) => Math.min(100, Math.max(min, Math.round(v)))

/** Wendet einen Befehl auf einen Zustand an. Unpassende Befehle ändern nichts (gleiches Objekt). */
export function reduceDevice(s: DeviceState, a: DeviceAction): DeviceState {
  if (s.kind === 'media' || s.kind === 'outlet') {
    if (a.type === 'toggle') return { ...s, on: !s.on }
    if (a.type === 'turn_on') return s.on ? s : { ...s, on: true }
    if (a.type === 'turn_off') return s.on ? { ...s, on: false } : s
    return s
  }
  if (s.kind === 'light') {
    switch (a.type) {
      case 'toggle':
        return { ...s, on: !s.on }
      case 'turn_on':
        return s.on ? s : { ...s, on: true }
      case 'turn_off':
        return s.on ? { ...s, on: false } : s
      case 'set_brightness': {
        // 0 % heißt aus, die letzte Helligkeit bleibt für das nächste Einschalten
        if (a.value <= 0) return s.on ? { ...s, on: false } : s
        const brightness = clampPct(a.value, 1)
        return s.on && s.brightness === brightness ? s : { ...s, on: true, brightness }
      }
      default:
        return s
    }
  }
  const go = (target: number): CoverState => (Math.abs(target - s.position) < 0.5 ? { ...s, position: target, target: null } : { ...s, target })
  switch (a.type) {
    case 'open':
      return go(100)
    case 'close':
      return go(0)
    case 'toggle':
      // Fährt er gerade, hält er an, sonst in die Gegenrichtung
      return s.target !== null ? { ...s, target: null } : go(s.position > 50 ? 0 : 100)
    case 'stop':
      return s.target === null ? s : { ...s, target: null, position: Math.round(s.position) }
    case 'set_position':
      return go(clampPct(a.value))
    default:
      return s
  }
}

/** Bewegt einen fahrenden Rollladen um dt Sekunden weiter. */
export function stepCover(s: CoverState, dt: number): CoverState {
  if (s.target === null) return s
  const step = (100 / COVER_TRAVEL_S) * dt
  const d = s.target - s.position
  if (Math.abs(d) <= step) return { ...s, position: s.target, target: null }
  return { ...s, position: s.position + Math.sign(d) * step }
}

export type StateOf = (f: Fixture) => DeviceState | undefined

/** Helligkeit je Raum 0 bis 1: das hellste eingeschaltete Licht, das dem Raum zugeordnet ist. */
export function roomLighting(floor: Floor, stateOf: StateOf): Map<string, number> {
  const m = new Map<string, number>()
  for (const f of floor.fixtures) {
    if (f.kind !== 'switch' || !f.roomId) continue
    const s = stateOf(f)
    if (s?.kind !== 'light' || !s.on) continue
    m.set(f.roomId, Math.max(m.get(f.roomId) ?? 0, s.brightness / 100))
  }
  return m
}

/** Wie weit ist jedes Fenster geschlossen, 0 (offen) bis 1 (zu). Bei mehreren Schaltern zählt der zuletzt gelistete. */
export function shutterClosure(floor: Floor, stateOf: StateOf): Map<string, number> {
  const m = new Map<string, number>()
  const windows = new Set(floor.openings.filter((o) => o.kind === 'window').map((o) => o.id))
  for (const f of floor.fixtures) {
    if (f.kind !== 'blind') continue
    const s = stateOf(f)
    if (s?.kind !== 'cover') continue
    for (const id of f.targets ?? []) if (windows.has(id)) m.set(id, 1 - s.position / 100)
  }
  return m
}

/** Kurzer Text für den Zustand, z. B. „An · 80 %“ oder „Offen“ */
export function describeState(s: DeviceState | undefined): string {
  if (!s) return 'Nicht verbunden'
  if (s.kind === 'light') return s.on ? `An · ${s.brightness} %` : 'Aus'
  if (s.kind === 'media' || s.kind === 'outlet') return s.on ? 'An' : 'Aus'
  const p = Math.round(s.position)
  const moving = s.target !== null ? (s.target > s.position ? 'Fährt hoch · ' : 'Fährt runter · ') : ''
  return moving + (p >= 100 ? 'Offen' : p <= 0 ? 'Geschlossen' : `${p} % offen`)
}

/** Möbel, die ein steuerbares Gerät sind (Smart-TV) */
export const isTvShape = (shape: string) => shape === 'tv' || shape === 'tv-wall'

/** Demo-Fernseher, Namensschema wie bei Home Assistant */
export const demoTv = (id: string): DeviceLink => ({ provider: 'demo', ref: `media_player.${id.slice(0, 8)}` })

/** Ist das Gerät gerade „aktiv“ (Licht, Steckdose oder Fernseher an, Rollladen nicht ganz offen)? */
export function isActive(s: DeviceState | undefined): boolean {
  if (!s) return false
  if (s.kind === 'cover') return (s.target ?? s.position) < 99.5
  return s.on
}

/** Befehl für „einschalten“ (on) bzw. „ausschalten“ (off). Beim Rollladen heißt on hochfahren, off runterfahren. */
export const switchAction = (kind: DeviceKind, to: 'on' | 'off'): DeviceAction => (kind === 'cover' ? { type: to === 'on' ? 'open' : 'close' } : { type: to === 'on' ? 'turn_on' : 'turn_off' })

/** Was ein Timer sinnvollerweise tut: Eingeschaltetes aus, Ausgeschaltetes an, offenen Rollladen runter, geschlossenen hoch */
export function timerTarget(s: DeviceState): 'on' | 'off' {
  if (s.kind === 'cover') return (s.target ?? s.position) > 50 ? 'off' : 'on'
  return s.on ? 'off' : 'on'
}

/** Beschriftung einer Aktion je Geräteart, z. B. „Einschalten“ oder „Runterfahren“ */
export const actionLabel = (kind: DeviceKind, to: 'on' | 'off'): string => (kind === 'cover' ? (to === 'on' ? 'Hochfahren' : 'Runterfahren') : to === 'on' ? 'Einschalten' : 'Ausschalten')
