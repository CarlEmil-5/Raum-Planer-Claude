import { DEFAULT_LOCATION, solarDay } from './automations'

/**
 * Tageslicht für die 3D-Ansicht: Sonnenstand zur gewählten Uhrzeit und daraus Licht- und Himmelsstärke.
 * Norden liegt im Plan oben (−y, in 3D −z), Osten rechts (+x).
 */

export interface Daylight {
  /** Richtung zur Sonne in 3D (Einheitsvektor, y nach oben) */
  dir: { x: number; y: number; z: number }
  /** Sonnenhöhe in Grad (negativ = unter dem Horizont) */
  elevation: number
  /** Stärke des direkten Sonnenlichts 0 bis 1 */
  sun: number
  /** Helligkeit von Himmel und Umgebung 0 bis 1 */
  sky: number
  /** Wie warm (abendrot) das Licht ist, 0 bis 1 */
  warm: number
}

const RAD = Math.PI / 180
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function daylightAt(date: Date, loc = DEFAULT_LOCATION): Daylight {
  const { decl, eqTime } = solarDay(date)
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60
  const trueSolar = utcMinutes + eqTime + 4 * loc.lon
  const ha = (trueSolar / 4 - 180) * RAD
  const lat = loc.lat * RAD
  const sinEl = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha)
  const el = Math.asin(sinEl)
  // Azimut von Norden im Uhrzeigersinn (Meeus: von Süden nach Westen, daher + 180°)
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) + Math.PI
  const cosEl = Math.cos(el)
  return {
    dir: { x: Math.sin(az) * cosEl, y: sinEl, z: -Math.cos(az) * cosEl },
    elevation: el / RAD,
    sun: smooth(-0.02, 0.2, sinEl),
    sky: 0.1 + 0.9 * smooth(-0.18, 0.25, sinEl),
    warm: 1 - smooth(0, 0.22, sinEl),
  }
}

/** Gewohnte Darstellung ohne Tageszeit: Sonne von Südwesten, volles Tageslicht */
export const STANDARD_DAYLIGHT: Daylight = (() => {
  const l = Math.hypot(-0.6, 0.9, 0.8)
  return { dir: { x: -0.6 / l, y: 0.9 / l, z: 0.8 / l }, elevation: 41, sun: 1, sky: 1, warm: 0 }
})()

/** Datum heute zur angegebenen Uhrzeit in Stunden (z. B. 18.5 = 18:30) */
export function atHour(hours: number, base = new Date()): Date {
  const d = new Date(base)
  d.setHours(Math.floor(hours), Math.round((hours % 1) * 60), 0, 0)
  return d
}

/** „18:30“ */
export const formatHour = (hours: number): string => `${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.round((hours % 1) * 60)).padStart(2, '0')}`
