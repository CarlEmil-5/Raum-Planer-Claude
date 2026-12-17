import { useSyncExternalStore } from 'react'
import { addEnergy, housePower } from '../core/energy'
import type { Home } from '../core/model'
import { deviceState } from './devices'

/**
 * Tagesverbrauch der Demo: die geschätzte Leistung wird sekündlich aufsummiert, solange die App offen ist,
 * und je Haus und Tag im Browser gemerkt (nur Zahlen, keine personenbezogenen Daten).
 */

const KEY = 'raumplaner.energy'
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

interface Saved {
  day: string
  /** Wh je Haus */
  homes: Record<string, number>
}

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    if (s && typeof s.day === 'string' && s.homes && typeof s.homes === 'object') return s
  } catch {
    /* ohne Speicher geht es auch */
  }
  return { day: dayKey(new Date()), homes: {} }
}

let saved = typeof localStorage === 'undefined' ? { day: dayKey(new Date()), homes: {} } : load()
let lastTick = 0
let version = 0
const listeners = new Set<() => void>()

/** Einmal je Sekunde aus dem Automations-Takt: Energie seit dem letzten Aufruf addieren */
export function tickEnergy(home: Home, now = new Date()): void {
  const day = dayKey(now)
  if (saved.day !== day) saved = { day, homes: {} }
  const dt = lastTick ? Math.min(5, (now.getTime() - lastTick) / 1000) : 0
  lastTick = now.getTime()
  if (dt <= 0) return
  const { total } = housePower(home, deviceState)
  saved.homes[home.id] = addEnergy(saved.homes[home.id] ?? 0, total, dt)
  // Nur alle 10 s speichern und neu zeichnen
  if (Math.floor(now.getTime() / 10_000) !== Math.floor((now.getTime() - dt * 1000) / 10_000)) {
    try {
      localStorage.setItem(KEY, JSON.stringify(saved))
    } catch {
      /* ignorieren */
    }
    version++
    listeners.forEach((l) => l())
  }
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Heutiger Verbrauch des Hauses in Wh */
export function useEnergyToday(homeId: string): number {
  useSyncExternalStore(subscribe, () => version, () => version)
  return saved.homes[homeId] ?? 0
}
