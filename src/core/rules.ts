import { isActive, isClimate, isSensor, type Controllable, type DeviceState } from './devices'
import { hubFloors } from './hub'
import type { Home } from './model'

/**
 * Feste Hausregeln, die im Hintergrund laufen.
 * Fenster offen: Heizkörper und Klimaanlagen im selben Raum gehen aus und nach dem Schließen wieder an.
 */

export type StateOf = (f: Controllable) => DeviceState | undefined

export interface WindowRuleResult {
  /** Diese Geräte jetzt ausschalten */
  pause: Controllable[]
  /** Diese Geräte wieder einschalten */
  resume: Controllable[]
  /** Neue Menge der von der Regel ausgeschalteten Geräte (Geräte-IDs) */
  paused: Set<string>
}

/** Räume (floorId:roomId) mit mindestens einem offenen Fenster laut Fensterkontakt */
export function roomsWithOpenWindow(home: Home, stateOf: StateOf): Set<string> {
  const open = new Set<string>()
  for (const f of hubFloors(home))
    for (const r of f.rooms) if (r.id && r.devices.some((d) => d.kind === 'contact' && isActive(stateOf(d.item)))) open.add(`${f.id}:${r.id}`)
  return open
}

/**
 * Ein Schritt der Fensterregel. paused enthält die Geräte, die die Regel selbst ausgeschaltet hat;
 * nur diese schaltet sie nach dem Schließen wieder ein, von Hand ausgeschaltete bleiben aus.
 */
export function windowRule(home: Home, stateOf: StateOf, paused: ReadonlySet<string>): WindowRuleResult {
  const open = roomsWithOpenWindow(home, stateOf)
  const next = new Set<string>()
  const pause: Controllable[] = []
  const resume: Controllable[] = []
  for (const f of hubFloors(home))
    for (const r of f.rooms)
      for (const d of r.devices) {
        const s = stateOf(d.item)
        if (!isClimate(s)) continue
        const windowOpen = open.has(`${f.id}:${r.id}`)
        if (windowOpen) {
          if (s.on) pause.push(d.item)
          if (s.on || paused.has(d.item.id)) next.add(d.item.id)
        } else if (paused.has(d.item.id) && !s.on) resume.push(d.item)
      }
  return { pause, resume, paused: next }
}

export interface Alarm {
  item: Controllable
  room: string
  kind: 'smoke'
}

/** Aktive Rauchalarme im Haus, mit Raumname */
export function smokeAlarms(home: Home, stateOf: StateOf): Alarm[] {
  const list: Alarm[] = []
  for (const f of hubFloors(home))
    for (const r of f.rooms)
      for (const d of r.devices) {
        const s = stateOf(d.item)
        if (d.kind === 'smoke' && isSensor(s) && s.active) list.push({ item: d.item, room: r.name, kind: 'smoke' })
      }
  return list
}
