import type { Home } from './model'
import { apply, type Command } from './commands'

/** Unveränderlicher Verlauf für Rückgängig/Wiederholen. */
export interface History {
  past: Home[]
  present: Home
  future: Home[]
}

export const HISTORY_LIMIT = 200

export const startHistory = (home: Home): History => ({ past: [], present: home, future: [] })

export function exec(h: History, cmd: Command, now = new Date()): History {
  const next = apply(h.present, cmd, now)
  if (next === h.present) return h
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] }
}

/** Rückgängig stellt den alten Inhalt her, zählt die Revision aber weiter (wichtig für den Sync). */
export function undo(h: History, now = new Date()): History {
  const prev = h.past.at(-1)
  if (!prev) return h
  const restored = { ...prev, revision: h.present.revision + 1, updatedAt: now.toISOString() }
  return { past: h.past.slice(0, -1), present: restored, future: [h.present, ...h.future] }
}

export function redo(h: History, now = new Date()): History {
  const next = h.future[0]
  if (!next) return h
  const restored = { ...next, revision: h.present.revision + 1, updatedAt: now.toISOString() }
  return { past: [...h.past, h.present], present: restored, future: h.future.slice(1) }
}
