import type { DeviceLink, Fixture, Floor, Furniture } from './model'

/**
 * Gerätezustand und Steuerbefehle, unabhängig vom Anbieter.
 * Die Oberfläche spricht nie direkt mit einem Gerät, sondern immer über einen DeviceProvider
 * (Demo jetzt, Home Assistant, HomeKit oder Matter später). So bleibt der Zugriff an einer Stelle
 * und lässt sich auf genau die freigegebenen Geräte begrenzen.
 */

/** outlet = schaltbare Steckdose, heater = Heizkörper mit Thermostat, ac = Klimaanlage */
export type DeviceKind = 'light' | 'cover' | 'media' | 'outlet' | 'heater' | 'ac'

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

/**
 * Heizkörper (Thermostat) oder Klimaanlage: an/aus, Solltemperatur und gemessene Raumtemperatur in °C.
 * Wie bei Home Assistant (climate) liegen Soll und Ist getrennt; die Heizung heizt nur, die Klimaanlage kühlt nur.
 */
export interface ClimateState {
  kind: 'heater' | 'ac'
  on: boolean
  /** Solltemperatur in °C (bleibt beim Ausschalten erhalten) */
  target: number
  /** Gemessene Temperatur in °C */
  current: number
}

export type DeviceState = LightState | CoverState | MediaState | OutletState | ClimateState

export type DeviceAction =
  | { type: 'toggle' }
  | { type: 'turn_on' }
  | { type: 'turn_off' }
  | { type: 'set_brightness'; value: number }
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'stop' }
  | { type: 'set_position'; value: number }
  /** Solltemperatur in °C, schaltet das Gerät dabei ein */
  | { type: 'set_temperature'; value: number }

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

export function deviceKindOf(f: Controllable): DeviceKind {
  if (!isFixture(f)) return 'media'
  if (f.kind === 'blind') return 'cover'
  if (f.kind === 'socket') return 'outlet'
  if (f.kind === 'heater' || f.kind === 'ac') return f.kind
  return 'light'
}

export const isClimateKind = (k: DeviceKind): k is ClimateState['kind'] => k === 'heater' || k === 'ac'
export const isClimate = (s: DeviceState | undefined): s is ClimateState => s?.kind === 'heater' || s?.kind === 'ac'

/** Einstellbereich der Solltemperatur in °C, Schrittweite 0,5 °C (wie an üblichen Thermostaten) */
export const TEMP_RANGE: Record<ClimateState['kind'], { min: number; max: number; step: number }> = {
  heater: { min: 7, max: 28, step: 0.5 },
  ac: { min: 16, max: 30, step: 0.5 },
}
/** Demo: Temperatur, auf die sich ein Raum ohne Gerät einpendelt (Heizung: kühler Wintertag, Klimaanlage: warmer Sommertag) */
export const AMBIENT: Record<ClimateState['kind'], number> = { heater: 17, ac: 27 }
/** Demo: so schnell ändert sich die gemessene Temperatur, in °C pro Sekunde (bewusst flott, damit man es sieht) */
export const CLIMATE_RATE = 0.1

export const clampTemp = (kind: ClimateState['kind'], v: number): number => {
  const r = TEMP_RANGE[kind]
  return Math.min(r.max, Math.max(r.min, Math.round(v / r.step) * r.step))
}

/** Temperatur für die Anzeige, z. B. „21,5 °C“ */
export const formatTemp = (v: number, unit = true): string => v.toFixed(1).replace('.', ',') + (unit ? ' °C' : '°')

export function defaultState(kind: DeviceKind): DeviceState {
  if (kind === 'cover') return { kind, position: 100, target: null }
  if (kind === 'heater') return { kind, on: false, target: 21, current: AMBIENT.heater }
  if (kind === 'ac') return { kind, on: false, target: 22, current: AMBIENT.ac }
  if (kind === 'media' || kind === 'outlet') return { kind, on: false }
  return { kind, on: false, brightness: 80 }
}

const clampPct = (v: number, min = 0) => Math.min(100, Math.max(min, Math.round(v)))

/** Wendet einen Befehl auf einen Zustand an. Unpassende Befehle ändern nichts (gleiches Objekt). */
export function reduceDevice(s: DeviceState, a: DeviceAction): DeviceState {
  if (isClimate(s)) {
    switch (a.type) {
      case 'toggle':
        return { ...s, on: !s.on }
      case 'turn_on':
        return s.on ? s : { ...s, on: true }
      case 'turn_off':
        return s.on ? { ...s, on: false } : s
      case 'set_temperature': {
        const target = clampTemp(s.kind, a.value)
        return s.on && s.target === target ? s : { ...s, on: true, target }
      }
      default:
        return s
    }
  }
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

/** Worauf sich die gemessene Temperatur zubewegt: Heizung heizt nur, Klimaanlage kühlt nur, aus heißt Umgebung */
export function climateGoal(s: ClimateState): number {
  const amb = AMBIENT[s.kind]
  if (!s.on) return amb
  return s.kind === 'heater' ? Math.max(s.target, amb) : Math.min(s.target, amb)
}

/** Demo: gemessene Temperatur um dt Sekunden weiterrechnen. Gleiches Objekt, wenn sie schon am Ziel ist. */
export function stepClimate(s: ClimateState, dt: number): ClimateState {
  const goal = climateGoal(s)
  const d = goal - s.current
  if (Math.abs(d) < 1e-6) return s
  const step = CLIMATE_RATE * dt
  return { ...s, current: Math.abs(d) <= step ? goal : Math.round((s.current + Math.sign(d) * step) * 1000) / 1000 }
}

/** Heizt oder kühlt das Gerät gerade aktiv (eingeschaltet und noch nicht am Ziel)? */
export const isWorking = (s: ClimateState): boolean => s.on && Math.abs(climateGoal(s) - s.current) >= 0.05 && climateGoal(s) !== AMBIENT[s.kind]

export interface ClimateSummary {
  /** Mittel der gemessenen Temperaturen */
  current: number
  /** Solltemperatur: die des ersten eingeschalteten Geräts, sonst die des ersten Geräts */
  target: number
  /** Mindestens ein Gerät ist an */
  on: boolean
  heating: boolean
  cooling: boolean
}

/** Raumklima aus den Zuständen aller Heizkörper und Klimaanlagen eines Raums. Ohne Gerät: undefined */
export function summarizeClimate(states: readonly (DeviceState | undefined)[]): ClimateSummary | undefined {
  const list = states.filter(isClimate)
  if (!list.length) return undefined
  const first = list.find((s) => s.on) ?? list[0]
  return {
    current: Math.round((list.reduce((n, s) => n + s.current, 0) / list.length) * 10) / 10,
    target: first.target,
    on: list.some((s) => s.on),
    heating: list.some((s) => s.kind === 'heater' && isWorking(s)),
    cooling: list.some((s) => s.kind === 'ac' && isWorking(s)),
  }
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
  if (isClimate(s)) {
    if (!s.on) return `Aus · ${formatTemp(s.current)}`
    const verb = isWorking(s) ? (s.kind === 'heater' ? 'Heizt auf' : 'Kühlt auf') : 'Hält'
    return `${verb} ${formatTemp(s.target)} · ist ${formatTemp(s.current)}`
  }
  const p = Math.round(s.position)
  const moving = s.target !== null ? (s.target > s.position ? 'Fährt hoch · ' : 'Fährt runter · ') : ''
  return moving + (p >= 100 ? 'Offen' : p <= 0 ? 'Geschlossen' : `${p} % offen`)
}

/** Heizung und Klimaanlage öffnen schon beim einfachen Tippen ihr Fenster mit dem Drehregler (Temperatur ist wichtiger als an/aus) */
export const tapOpensOptions = (f: Controllable): boolean => isClimateKind(deviceKindOf(f))

/** Möbel, die ein steuerbares Gerät sind (Smart-TV) */
export const isTvShape = (shape: string) => shape === 'tv' || shape === 'tv-wall'

/** Demo-Fernseher, Namensschema wie bei Home Assistant */
export const demoTv = (id: string): DeviceLink => ({ provider: 'demo', ref: `media_player.${id.slice(0, 8)}` })

/** Ist das Gerät gerade „aktiv“ (Licht, Steckdose, Fernseher, Heizung oder Klimaanlage an, Rollladen nicht ganz offen)? */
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
