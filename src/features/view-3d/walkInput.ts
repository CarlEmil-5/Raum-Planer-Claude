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
  /** Nach dem Ankommen dorthin schauen (Blickrichtung und Neigung), z. B. aufs Hauspanel */
  face: { heading: number; pitch: number } | null = null
  /** Sofort an einen anderen Ort versetzen (z. B. zum Hauspanel in einem anderen Raum) */
  jump: { pos: Vec2; heading: number; pitch: number } | null = null

  setStick(x: number, y: number) {
    this.stick = { x, y }
  }
  walkTo(p: Vec2 | null, face: { heading: number; pitch: number } | null = null) {
    this.target = p
    this.face = face
  }
  jumpTo(pos: Vec2, heading: number, pitch: number) {
    this.reset()
    this.jump = { pos, heading, pitch }
  }
  /** Versetzen abholen (einmalig) */
  takeJump() {
    const j = this.jump
    this.jump = null
    return j
  }
  /** Ziel erreicht oder aufgegeben; die Blickrichtung danach bleibt bestehen */
  arrive() {
    this.target = null
  }
  stopFacing() {
    this.face = null
  }
  reset() {
    this.stick = { x: 0, y: 0 }
    this.target = null
    this.face = null
    this.jump = null
  }
}
