import type { Vec2 } from '../../core/model'

/**
 * Eingaben, die von außerhalb der 3D-Szene kommen (Joystick, Tippen auf den Boden).
 * Ein veränderliches Objekt mit Methoden, damit die Werte pro Bild gelesen werden können,
 * ohne React bei jeder Fingerbewegung neu rendern zu lassen.
 */
export class WalkInput {
  /** Joystick: x seitwärts, y vorwärts, jeweils −1 … 1 */
  stick = { x: 0, y: 0 }
  /** Ziel, zu dem automatisch gelaufen wird (nächster Wegpunkt) */
  target: Vec2 | null = null
  /** Weitere Wegpunkte danach (um Treppen und Becken herum) */
  route: Vec2[] = []
  /** Nach dem Ankommen dorthin schauen (Blickrichtung und Neigung), z. B. aufs Hauspanel */
  face: { heading: number; pitch: number } | null = null
  /** Sofort an einen anderen Ort versetzen (z. B. zum Hauspanel in einem anderen Raum) */
  jump: { pos: Vec2; heading: number; pitch: number } | null = null
  /** Über einen Weg (Treppe, Poolstufen) gehen: erst zum Einstieg laufen, dann von selbst hinauf oder hinunter */
  climb: { linkId: string; fromEnd: boolean } | null = null

  setStick(x: number, y: number) {
    this.stick = { x, y }
  }
  walkTo(p: Vec2 | null, face: { heading: number; pitch: number } | null = null) {
    this.target = p
    this.route = []
    this.face = face
  }
  /** Über Wegpunkte laufen; der letzte ist das Ziel */
  walkRoute(points: Vec2[], face: { heading: number; pitch: number } | null = null) {
    this.target = points[0] ?? null
    this.route = points.slice(1)
    this.face = face
  }
  jumpTo(pos: Vec2, heading: number, pitch: number) {
    this.reset()
    this.jump = { pos, heading, pitch }
  }
  /** Zum Einstieg eines Wegs laufen und ihn dann von selbst gehen */
  climbVia(linkId: string, fromEnd: boolean, route: Vec2[]) {
    this.reset()
    this.walkRoute(route)
    this.climb = { linkId, fromEnd }
  }
  /** Gang über einen Weg abbrechen oder erledigt */
  cancelClimb() {
    this.climb = null
  }
  /** Ohne zu laufen in eine Richtung schauen */
  lookAt(face: { heading: number; pitch: number }) {
    this.face = face
  }
  /** Versetzen abholen (einmalig) */
  takeJump() {
    const j = this.jump
    this.jump = null
    return j
  }
  /** Ziel erreicht oder aufgegeben; die Blickrichtung danach bleibt bestehen */
  arrive() {
    this.target = this.route.shift() ?? null
  }
  /** Weg aufgeben (z. B. festgesteckt) */
  giveUp() {
    this.target = null
    this.route = []
  }
  stopFacing() {
    this.face = null
  }
  reset() {
    this.stick = { x: 0, y: 0 }
    this.target = null
    this.route = []
    this.face = null
    this.jump = null
    this.climb = null
  }
}
