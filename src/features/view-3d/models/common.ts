import * as THREE from 'three'
import type { DeviceState } from '../../../core/devices'
import type { Floor, Furniture } from '../../../core/model'

/**
 * Gemeinsames für die frei modellierten Objekte (Treppen, Pool, Pflanzen, Tiere, Kino):
 * Farben im stilisierten Look, Ton-Modell-Farben und ein fester Zufall je Objekt.
 */

export interface ModelProps {
  item: Furniture
  modern: boolean
  selected: boolean
  /** Licht des Raums (0 bis 1), z. B. für Gartenleuchten und Lichterketten */
  glow: number
  state?: DeviceState
  floor: Floor
}

export const CLAY = { light: '#f3eee6', mid: '#e4d8c6', dark: '#b2a491' } as const
export const SELECTED = '#8fb0ff'

/** Farbe je nach Darstellung: modern bunt, Ton-Modell in drei Grautönen */
export function tint(modern: boolean, selected: boolean, color: string, clay: keyof typeof CLAY = 'mid'): string {
  if (selected) return SELECTED
  return modern ? color : CLAY[clay]
}

/** Fester Zufall aus einer Kennung: gleiche Kennung, gleiches Bild (Blumen, Äpfel, Flugbahnen) */
export function seeded(id: string): () => number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  let seed = (h >>> 0) % 2147483646 || 1
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

/** Annäherung an einen Zielwert, unabhängig von der Bildrate (rate = 1/Sekunden) */
export const approach = (cur: number, target: number, rate: number, dt: number) => (Math.abs(target - cur) < 0.002 ? target : cur + (target - cur) * (1 - Math.exp(-rate * Math.min(dt, 0.1))))

/** Gemeinsame Geometrien, einmal erzeugt (viele kleine Teile teilen sich dieselbe Form) */
const geoCache = new Map<string, THREE.BufferGeometry>()
export function shared<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key)
  if (!g) {
    g = make()
    geoCache.set(key, g)
  }
  return g as T
}
