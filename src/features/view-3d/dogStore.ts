import { useSyncExternalStore } from 'react'

/**
 * Was der Hund gerade tut. Nur Darstellung im Rundgang, keine Änderung am Haus
 * (deshalb kein Command): Haltung bleibt bis zum nächsten Befehl, Kunststücke laufen einmal ab.
 */
export type DogPose = 'lie' | 'sit' | 'stand'
export type DogTrick = 'spin' | 'pet' | 'paw'
export type DogCommand = DogPose | DogTrick

export interface DogState {
  pose: DogPose
  trick: DogTrick | null
  /** Startzeit des Kunststücks in Sekunden (performance.now) */
  at: number
}

/** Dauer der Kunststücke in Sekunden */
export const TRICK_SECONDS: Record<DogTrick, number> = { spin: 2.2, pet: 6, paw: 4 }

const IDLE: DogState = { pose: 'lie', trick: null, at: 0 }
const states = new Map<string, DogState>()
const listeners = new Set<() => void>()

export const nowSeconds = () => performance.now() / 1000

export function dogState(id: string): DogState {
  const s = states.get(id) ?? IDLE
  // Abgelaufenes Kunststück vergessen
  if (s.trick && nowSeconds() - s.at > TRICK_SECONDS[s.trick]) return { ...s, trick: null }
  return s
}

export function commandDog(id: string, cmd: DogCommand) {
  const cur = dogState(id)
  let next: DogState
  if (cmd === 'lie' || cmd === 'sit' || cmd === 'stand') next = { pose: cmd, trick: null, at: nowSeconds() }
  // Drehen geht im Stehen, Pfote geben im Sitzen; Streicheln in jeder Haltung
  else if (cmd === 'spin') next = { pose: 'stand', trick: 'spin', at: nowSeconds() }
  else if (cmd === 'paw') next = { pose: 'sit', trick: 'paw', at: nowSeconds() }
  else next = { pose: cur.pose, trick: 'pet', at: nowSeconds() }
  states.set(id, next)
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Für die Oberfläche: Haltung des Hundes (ändert sich nur durch Befehle) */
export function useDogPose(id: string): DogPose {
  return useSyncExternalStore(subscribe, () => (states.get(id) ?? IDLE).pose)
}

export const DOG_POSE_LABEL: Record<DogPose, string> = { lie: 'liegt', sit: 'sitzt', stand: 'steht' }
