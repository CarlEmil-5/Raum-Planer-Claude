import type { Vec2 } from '../../core/model'

/**
 * Eingaben, die von außerhalb der 3D-Szene kommen (Joystick, Tippen auf den Boden).
 * Ein veränderliches Objekt mit Methoden, damit die Werte pro Bild gelesen werden können,
 * ohne React bei jeder Fingerbewegung neu rendern zu lassen.
 */
export class WalkInput {
  /** Joystick: x seitwärts, y vorwärts, jeweils −1 … 1 */
  stick = { x: 0, y: 0 }
  /** Ziel, zu dem automatisch gelaufen wird */
  target: Vec2 | null = null

  setStick(x: number, y: number) {
    this.stick = { x, y }
  }
  walkTo(p: Vec2 | null) {
    this.target = p
  }
  reset() {
    this.stick = { x: 0, y: 0 }
    this.target = null
  }
}
