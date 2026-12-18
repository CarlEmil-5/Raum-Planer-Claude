import { dist, pointInPolygon, projectOnSegment } from './geometry'
import { newId, type DeviceLink, type Fixture, type FixtureKind, type Floor, type Opening, type Room, type Vec2, type Wall } from './model'

/**
 * Schalter an der Wand: Lage, Raum- und Fensterzuordnung.
 * Ein Schalter merkt sich Wand, Abstand vom Wandanfang und Wandseite. So wandert er mit,
 * wenn die Wand verschoben oder nachgemessen wird.
 */

/** Übliche Montagehöhe für Schalter in m (DIN 18015-3: 105 cm) */
export const SWITCH_HEIGHT = 1.05
/** Wandelemente, die das Planen setzen kann: Licht- und Rollladenschalter, Steckdose, Hauspanel, Heizkörper und Klimaanlage. Netzwerk folgt später. */
export type SwitchKind = Extract<FixtureKind, 'switch' | 'blind' | 'socket' | 'panel' | 'heater' | 'ac' | 'contact' | 'smoke' | 'motion'>
export const SWITCH_KINDS: readonly SwitchKind[] = ['switch', 'blind', 'socket', 'heater', 'ac', 'contact', 'motion', 'smoke', 'panel']
export const SWITCH_LABEL: Record<SwitchKind, string> = {
  switch: 'Licht',
  blind: 'Rollladen',
  socket: 'Steckdose',
  panel: 'Hauspanel',
  heater: 'Heizung',
  ac: 'Klimaanlage',
  contact: 'Fensterkontakt',
  smoke: 'Rauchmelder',
  motion: 'Bewegungsmelder',
}
/**
 * Übliche Montagehöhen (Mitte des Elements) in m: Schalter 105 cm, Steckdosen 30 cm (DIN 18015-3), Wandtablet auf Augenhöhe 140 cm,
 * Heizkörper 60 cm hoch mit 15 cm Bodenabstand (Mitte 45 cm), Klimaanlage knapp unter der Decke (Mitte 215 cm).
 */
export const MOUNT_HEIGHT: Record<SwitchKind, number> = { switch: SWITCH_HEIGHT, blind: SWITCH_HEIGHT, socket: 0.3, panel: 1.4, heater: 0.45, ac: 2.15, contact: 1.9, smoke: 2.3, motion: 2.2 }
/** Melder, die nahe der Decke sitzen: Abstand zur Decke in m (Rauchmelder an der Wand 30 bis 50 cm unter der Decke) */
const BELOW_CEILING: Partial<Record<SwitchKind, number>> = { ac: 0.25, smoke: 0.35, motion: 0.3 }
/** Breite der größeren Wandgeräte in m (Heizkörper, Klimaanlage), für Plan und 3D */
export const FIXTURE_WIDTH: Partial<Record<SwitchKind, number>> = { heater: 0.8, ac: 0.9 }

export interface FixturePose {
  /** Punkt auf der Wandoberfläche (bzw. die gespeicherte Position ohne Wand) */
  point: Vec2
  /** Blickrichtung des Schalters in den Raum, Einheitsvektor */
  normal: Vec2
  wall?: Wall
}

function frame(w: Wall) {
  const len = dist(w.a, w.b) || 1
  const u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }
  return { len, u, n: { x: -u.y, y: u.x } }
}

/** Wo sitzt der Schalter gerade? Folgt der Wand, fällt ohne Wand auf die gespeicherte Position zurück. */
export function fixturePose(floor: Floor, fx: Fixture): FixturePose {
  const wall = fx.wallId ? floor.walls.find((w) => w.id === fx.wallId) : undefined
  if (!wall || fx.offset === undefined) return { point: fx.position, normal: { x: 0, y: -1 } }
  const { len, u, n } = frame(wall)
  const side = fx.side ?? 1
  const along = Math.min(Math.max(fx.offset, 0), len)
  const k = (wall.thickness / 2) * side
  return {
    point: { x: wall.a.x + u.x * along + n.x * k, y: wall.a.y + u.y * along + n.y * k },
    normal: { x: n.x * side, y: n.y * side },
    wall,
  }
}

/** Raum, in den ein Punkt vor der Wand zeigt (20 cm vor der Oberfläche) */
export function roomInFront(floor: Floor, point: Vec2, normal: Vec2): Room | undefined {
  const probe = { x: point.x + normal.x * 0.2, y: point.y + normal.y * 0.2 }
  return floor.rooms.find((r) => pointInPolygon(probe, r.polygon))
}

/** Fenster in den Wänden eines Raums: Mitte des Fensters liegt auf dem Raumumriss (mit Wandstärke als Toleranz) */
export function windowsOfRoom(floor: Floor, roomId: string): Opening[] {
  const room = floor.rooms.find((r) => r.id === roomId)
  if (!room) return []
  return floor.openings.filter((o) => {
    if (o.kind !== 'window') return false
    const w = floor.walls.find((x) => x.id === o.wallId)
    if (!w) return false
    const { u } = frame(w)
    const c = { x: w.a.x + u.x * o.offset, y: w.a.y + u.y * o.offset }
    return room.polygon.some((a, i) => projectOnSegment(c, a, room.polygon[(i + 1) % room.polygon.length]).dist <= w.thickness / 2 + 0.05)
  })
}

/** Name ohne Doppelung: „Licht Küche“, sonst „Licht Küche 2“ usw. */
export function uniqueName(floor: Floor, base: string): string {
  const names = new Set(floor.fixtures.map((f) => f.name))
  if (!names.has(base)) return base
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`
}

/** Demo-Gerät passend zur Schalterart, Namensschema wie bei Home Assistant. Das Hauspanel ist selbst kein Gerät. */
export function demoDevice(kind: SwitchKind, id: string): DeviceLink | undefined {
  if (kind === 'panel') return undefined
  const domain = kind === 'blind' ? 'cover' : kind === 'socket' ? 'switch' : kind === 'heater' || kind === 'ac' ? 'climate' : kind === 'contact' || kind === 'smoke' || kind === 'motion' ? 'binary_sensor' : 'light'
  return { provider: 'demo', ref: `${domain}.${id.slice(0, 8)}` }
}

/** Mitte eines Fensters im Plan */
function windowCenter(floor: Floor, o: Opening): Vec2 | undefined {
  const w = floor.walls.find((x) => x.id === o.wallId)
  if (!w) return undefined
  const { u } = frame(w)
  return { x: w.a.x + u.x * o.offset, y: w.a.y + u.y * o.offset }
}

/** Das Fenster des Raums, das einem Punkt (Schalter) am nächsten liegt. So steuert ein Rollladenschalter das Fenster, neben dem er hängt. */
export function nearestWindow(floor: Floor, roomId: string, point: Vec2): Opening | undefined {
  let best: Opening | undefined
  let bestD = Infinity
  for (const o of windowsOfRoom(floor, roomId)) {
    const c = windowCenter(floor, o)
    const d = c ? dist(c, point) : Infinity
    if (d < bestD) {
      best = o
      bestD = d
    }
  }
  return best
}

/**
 * Neuer Schalter an einer Wand. Die Seite ergibt sich aus dem angetippten Punkt,
 * Raum und Fenster werden passend vorbelegt, damit er sofort funktioniert.
 */
export function switchOnWall(floor: Floor, kind: SwitchKind, wall: Wall, along: number, tap: Vec2, id = newId()): Fixture {
  const { len, u, n } = frame(wall)
  const offset = Math.min(Math.max(Math.round(along / 0.01) * 0.01, 0.05), Math.max(0.05, len - 0.05))
  const base = { x: wall.a.x + u.x * offset, y: wall.a.y + u.y * offset }
  let side: 1 | -1 = (tap.x - base.x) * n.x + (tap.y - base.y) * n.y >= 0 ? 1 : -1
  // Liegt auf der getippten Seite kein Raum, aber auf der anderen, kommt der Schalter dorthin
  const face = (s: 1 | -1) => ({ x: base.x + n.x * (wall.thickness / 2) * s, y: base.y + n.y * (wall.thickness / 2) * s })
  const nrm = (s: 1 | -1) => ({ x: n.x * s, y: n.y * s })
  const watchesWindow = kind === 'blind' || kind === 'contact'
  const front = (s: 1 | -1) => roomInFront(floor, face(s), nrm(s))
  if (!front(side) && front(-side as 1 | -1)) side = -side as 1 | -1
  // Rollladenschalter und Fensterkontakte gehören nach innen, auch wenn draußen ein Garten oder eine Terrasse liegt
  else if (watchesWindow && front(side)?.outdoor && front(-side as 1 | -1) && !front(-side as 1 | -1)?.outdoor) side = -side as 1 | -1
  const point = face(side)
  const room = roomInFront(floor, point, nrm(side))
  const label = SWITCH_LABEL[kind]
  const win = watchesWindow && room ? nearestWindow(floor, room.id, point) : undefined
  const gap = BELOW_CEILING[kind]
  return {
    id,
    kind,
    name: uniqueName(floor, room ? `${label} ${room.name}` : label),
    position: point,
    // Klimaanlage und Melder bleiben bei niedrigen Wänden unter der Decke
    mountHeight: gap !== undefined ? Math.min(MOUNT_HEIGHT[kind], wall.height - gap) : MOUNT_HEIGHT[kind],
    wallId: wall.id,
    offset,
    side,
    roomId: room?.id,
    targets: watchesWindow ? (win ? [win.id] : []) : undefined,
    dimmable: kind === 'switch' ? true : undefined,
    device: demoDevice(kind, id),
  }
}

/** Wandelemente, die das Planen anzeigt und steuert */
export const isSwitch = (f: Fixture): f is Fixture & { kind: SwitchKind } => (SWITCH_KINDS as readonly string[]).includes(f.kind)

export const roomName = (floor: Floor, roomId: string | undefined) => floor.rooms.find((r) => r.id === roomId)?.name
