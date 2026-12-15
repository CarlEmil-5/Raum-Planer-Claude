/**
 * Tippen, Doppeltippen und langes Drücken auf Geräten, gleich im Plan und in 3D:
 * einmal tippen schaltet, doppelt tippen oder lange drücken öffnet die Optionen.
 * Ein einzelnes Tippen wartet kurz, ob ein zweites folgt, damit ein Doppeltippen nicht zweimal schaltet.
 */

export const DOUBLE_TAP_MS = 260
export const LONG_PRESS_MS = 500

interface Pending {
  key: string
  run: () => void
  timer: ReturnType<typeof setTimeout>
}

let pendingTap: Pending | null = null
let longPress: { timer: ReturnType<typeof setTimeout>; fired: boolean } | null = null

/** Finger bzw. Maustaste geht auf einem Gerät runter: startet die Erkennung für langes Drücken */
export function pressStart(onLong: () => void): void {
  pressCancel()
  const lp = {
    fired: false,
    timer: setTimeout(() => {
      lp.fired = true
      onLong()
    }, LONG_PRESS_MS),
  }
  longPress = lp
}

/** Bewegung oder Abbruch: kein langes Drücken mehr */
export function pressCancel(): void {
  if (longPress) clearTimeout(longPress.timer)
  longPress = null
}

/**
 * Loslassen ohne Bewegung. Gibt false zurück, wenn das lange Drücken schon ausgelöst hat (dann zählt es nicht als Tippen).
 * key unterscheidet die Geräte, damit zwei schnelle Tipps auf verschiedene Geräte beide schalten.
 */
export function pressEnd(key: string, onTap: () => void, onDouble: () => void): boolean {
  const fired = longPress?.fired ?? false
  pressCancel()
  if (fired) return false
  if (pendingTap && pendingTap.key === key) {
    clearTimeout(pendingTap.timer)
    pendingTap = null
    onDouble()
    return true
  }
  if (pendingTap) {
    // Anderes Gerät: das wartende Tippen sofort ausführen
    clearTimeout(pendingTap.timer)
    const run = pendingTap.run
    pendingTap = null
    run()
  }
  const p: Pending = {
    key,
    run: onTap,
    timer: setTimeout(() => {
      if (pendingTap === p) pendingTap = null
      onTap()
    }, DOUBLE_TAP_MS),
  }
  pendingTap = p
  return true
}
