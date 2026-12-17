import { isClimate, isWorking, type Controllable, type DeviceState } from './devices'
import { hubFloors } from './hub'
import type { Home } from './model'

/**
 * Energieanzeige: geschätzte Leistung je Gerät, Raum und Haus in Watt.
 * Ohne echte Messung sind das typische Werte (Demo). Echte Geräte mit Strommessung liefern später ihren Messwert.
 */

/** Typische Leistung in W: LED-Leuchte bei voller Helligkeit, Fernseher, Gerät an der Steckdose, Rollladenmotor beim Fahren */
export const TYPICAL_W = { light: 12, media: 90, outlet: 60, cover: 120, standby: 0.5 }
/**
 * Heizkörper und Klimaanlage: Leistung beim aktiven Heizen bzw. Kühlen und beim Halten der Temperatur.
 * Beim Heizkörper ist das die abgegebene Wärme (z. B. aus Gas oder Wärmepumpe), bei der Klimaanlage Strom.
 */
export const CLIMATE_W = { heater: { working: 800, holding: 150 }, ac: { working: 900, holding: 120 } }

/** Geschätzte Leistung eines Geräts in W */
export function powerOf(s: DeviceState | undefined): number {
  if (!s) return 0
  switch (s.kind) {
    case 'light':
      return s.on ? Math.max(1, (TYPICAL_W.light * s.brightness) / 100) : TYPICAL_W.standby
    case 'media':
      return s.on ? TYPICAL_W.media : TYPICAL_W.standby
    case 'outlet':
      return s.on ? TYPICAL_W.outlet : 0
    case 'cover':
      return s.target !== null ? TYPICAL_W.cover : 0
    default:
      if (isClimate(s)) return s.on ? CLIMATE_W[s.kind][isWorking(s) ? 'working' : 'holding'] : 0
      return 0
  }
}

export interface RoomPower {
  roomId: string
  name: string
  watts: number
}

/** Leistung je Raum und gesamt */
export function housePower(home: Home, stateOf: (f: Controllable) => DeviceState | undefined): { total: number; rooms: RoomPower[] } {
  const rooms: RoomPower[] = []
  for (const f of hubFloors(home))
    for (const r of f.rooms) rooms.push({ roomId: r.id, name: r.name, watts: r.devices.reduce((n, d) => n + powerOf(stateOf(d.item)), 0) })
  return { total: rooms.reduce((n, r) => n + r.watts, 0), rooms }
}

/** Anzeige, z. B. „240 W“ oder „1,2 kW“ */
export const formatWatts = (w: number): string => (w >= 1000 ? `${(w / 1000).toFixed(1).replace('.', ',')} kW` : `${Math.round(w)} W`)
/** Anzeige, z. B. „0,35 kWh“ */
export const formatKwh = (wh: number): string => `${(wh / 1000).toFixed(wh < 10_000 ? 2 : 1).replace('.', ',')} kWh`

/** Energie aufsummieren: Leistung in W über dt Sekunden ergibt Wh */
export const addEnergy = (wh: number, watts: number, dtSeconds: number): number => wh + (watts * dtSeconds) / 3600
