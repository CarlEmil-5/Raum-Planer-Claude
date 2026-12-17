import { deviceKindOf, isFixture, type Controllable, type DeviceKind } from './devices'
import { pointInPolygon } from './geometry'
import type { Floor, Home } from './model'

/**
 * Übersicht für die Hauszentrale: alle steuerbaren Geräte des Hauses, nach Etage und Raum sortiert.
 * Das Hauspanel selbst ist kein Gerät und erscheint nicht.
 */

export interface HubDevice {
  item: Controllable
  floorId: string
  kind: DeviceKind
}

export interface HubRoom {
  /** Raum-ID, leer für Geräte ohne Raum */
  id: string
  name: string
  devices: HubDevice[]
}

export interface HubFloor {
  id: string
  name: string
  rooms: HubRoom[]
}

/** Raum eines Geräts: beim Schalter der zugeordnete Raum, beim Möbel der Raum unter seiner Mitte */
export function roomOfDevice(floor: Floor, item: Controllable): string | undefined {
  if (isFixture(item)) return item.roomId
  return floor.rooms.find((r) => pointInPolygon(item.position, r.polygon))?.id
}

const ORDER: Record<DeviceKind, number> = { light: 0, cover: 1, heater: 2, ac: 3, outlet: 4, media: 5, contact: 6, motion: 7, smoke: 8 }

export function hubFloors(home: Home): HubFloor[] {
  return [...home.floors]
    .sort((a, b) => a.level - b.level)
    .map((floor) => {
      const items: Controllable[] = [...floor.fixtures.filter((f) => f.device), ...floor.furniture.filter((f) => f.device)]
      const byRoom = new Map<string, HubDevice[]>()
      for (const item of items) {
        const key = roomOfDevice(floor, item) ?? ''
        const list = byRoom.get(key) ?? []
        list.push({ item, floorId: floor.id, kind: deviceKindOf(item) })
        byRoom.set(key, list)
      }
      const rooms: HubRoom[] = [...floor.rooms.map((r) => ({ id: r.id, name: r.name })), { id: '', name: 'Ohne Raum' }]
        .filter((r) => byRoom.has(r.id))
        .map((r) => ({ ...r, devices: byRoom.get(r.id)!.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.item.name.localeCompare(b.item.name, 'de')) }))
      return { id: floor.id, name: floor.name, rooms }
    })
    .filter((f) => f.rooms.length > 0)
}

/** Alle Geräte des Hauses einer Art, z. B. für „Alle Lichter aus“ */
export const devicesOfKind = (home: Home, kinds: readonly DeviceKind[]): HubDevice[] => hubFloors(home).flatMap((f) => f.rooms.flatMap((r) => r.devices.filter((d) => kinds.includes(d.kind))))
