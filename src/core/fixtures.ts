import { dist, pointInPolygon, projectOnSegment } from './geometry'
import { newId, type DeviceLink, type Fixture, type FixtureKind, type Floor, type Opening, type Room, type Vec2, type Wall } from './model'

/**
 * Schalter an der Wand: Lage, Raum- und Fensterzuordnung.
 * Ein Schalter merkt sich Wand, Abstand vom Wandanfang und Wandseite. So wandert er mit,
 * wenn die Wand verschoben oder nachgemessen wird.
 */

/** Übliche Montagehöhe für Schalter in m (DIN 18015-3: 105 cm) */
export const SWITCH_HEIGHT = 1.05
/** Schalter, die das Planen kennt. Steckdosen und Netzwerk folgen später. */
export type SwitchKind = Extract<FixtureKind, 'switch' | 'blind'>
export const SWITCH_LABEL: Record<SwitchKind, string> = { switch: 'Licht', blind: 'Rollladen' }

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

/** Demo-Gerät passend zur Schalterart, Namensschema wie bei Home Assistant */
export const demoDevice = (kind: SwitchKind, id: string): DeviceLink => ({ provider: 'demo', ref: `${kind === 'blind' ? 'cover' : 'light'}.${id.slice(0, 8)}` })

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
  if (!roomInFront(floor, face(side), nrm(side)) && roomInFront(floor, face(-side as 1 | -1), nrm(-side as 1 | -1))) side = -side as 1 | -1
  const point = face(side)
  const room = roomInFront(floor, point, nrm(side))
  const label = SWITCH_LABEL[kind]
  return {
    id,
    kind,
    name: uniqueName(floor, room ? `${label} ${room.name}` : label),
    position: point,
    mountHeight: SWITCH_HEIGHT,
    wallId: wall.id,
    offset,
    side,
    roomId: room?.id,
    targets: kind === 'blind' && room ? windowsOfRoom(floor, room.id).map((o) => o.id) : undefined,
    dimmable: kind === 'switch' ? true : undefined,
    device: demoDevice(kind, id),
  }
}

/** Schalter, die das Planen anzeigt und steuert */
export const isSwitch = (f: Fixture): f is Fixture & { kind: SwitchKind } => f.kind === 'switch' || f.kind === 'blind'

export const roomName = (floor: Floor, roomId: string | undefined) => floor.rooms.find((r) => r.id === roomId)?.name
