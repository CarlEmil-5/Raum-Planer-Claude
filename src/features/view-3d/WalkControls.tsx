import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Vec2 } from '../../core/model'
import type { WalkInput } from './walkInput'
import { collide, type Segment } from '../../core/walk'
import { endIsHere, enterLink, pathAt, type Basin, type PathEnd, type WalkLink } from '../../core/climb'

export interface Pose {
  pos: Vec2
  heading: number
  /** Blickneigung (nur beim Start nach einem Etagenwechsel) */
  pitch?: number
  /** Wo man gerade geht: auf der Etage, auf einem Weg (Treppe, Poolstufen) oder im Becken */
  mode?: 'floor' | 'path' | 'basin'
  basinId?: string
}

/** Ankunft auf einer anderen Etage über eine Treppe */
export interface FloorChange {
  floorId: string
  pos: Vec2
  heading: number
  pitch: number
}

type Mode = { kind: 'floor' } | { kind: 'path'; link: WalkLink; s: number; auto: number } | { kind: 'basin'; basin: Basin } | { kind: 'leaving' }

export const EYE = 1.62
const SPEED = 1.5
const TURN = 1.9
/** Auf Treppen geht man etwas langsamer */
const CLIMB = 0.85
/** Normale Blickneigung im Rundgang */
const LEVEL_PITCH = -0.08

/**
 * Ich-Perspektive: Ziehen schaut sich um, W/A/S/D oder Pfeile und Joystick laufen,
 * Tippen auf den Boden läuft dorthin. Beim Betreten fliegt die Kamera sanft an den Startpunkt.
 */
export function WalkControls({
  start,
  segments,
  elevation,
  input,
  flyIn = true,
  onLanded,
  onPose,
  area,
  floorId,
  links = [],
  basins = [],
  blocked,
  onFloor,
}: {
  start: Pose
  segments: Segment[]
  elevation: number
  input: WalkInput
  /** Kamera vom bisherigen Standpunkt sanft heranfliegen lassen */
  flyIn?: boolean
  /** Meldet, wenn die Kamera angekommen ist (sofort, wenn sie nicht hineinfliegt) */
  onLanded?: () => void
  onPose: (p: Pose) => void
  /** Begehbare Fläche: liefert den erlaubten Standpunkt nach einem Schritt (z. B. nicht über das Grundstück hinaus) */
  area?: (before: Vec2, after: Vec2) => Vec2
  /** Etage, auf der man läuft */
  floorId: string
  /** Begehbare Wege mit Höhe (Treppen, Poolstufen) und Becken */
  links?: WalkLink[]
  basins?: Basin[]
  /** Wege, die gerade gesperrt sind (z. B. Pool mit geschlossener Abdeckung) */
  blocked?: ReadonlySet<string>
  /** Oben oder unten an einer Treppe angekommen: auf der anderen Etage weitergehen */
  onFloor?: (to: FloorChange) => void
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const pos = useRef<Vec2>({ ...start.pos })
  // heading: Blickrichtung in der Ebene, 0 = +y im Plan (= +z in 3D)
  const heading = useRef(start.heading)
  const pitch = useRef(start.pitch ?? LEVEL_PITCH)
  const mode = useRef<Mode>({ kind: 'floor' })
  // Augenhöhe folgt Stufen und Becken weich nach, wie beim echten Gehen
  const eyeY = useRef(elevation + EYE)
  // Gehrhythmus für ein leichtes Wippen des Blicks
  const stride = useRef(0)
  const live = useRef({ links, basins, blocked, onFloor, floorId })
  useEffect(() => {
    live.current = { links, basins, blocked, onFloor, floorId }
  }, [links, basins, blocked, onFloor, floorId])
  const keys = useRef(new Set<string>())
  const fly = useRef<{ t: number; fromPos: THREE.Vector3; fromQ: THREE.Quaternion } | null>(flyIn ? { t: 0, fromPos: camera.position.clone(), fromQ: camera.quaternion.clone() } : null)
  const lastReport = useRef(0)
  const landed = useRef(onLanded)
  useEffect(() => {
    landed.current = onLanded
  }, [onLanded])

  const size = useThree((s) => s.size)
  useEffect(() => {
    if (!flyIn) onLanded?.()
    // nur beim Start des Rundgangs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera
    const prevFov = cam.fov
    // Mindestens ~85° Blick in die Breite, damit man auch im Hochformat (iPhone) den Raum sieht
    const aspect = size.width / Math.max(1, size.height)
    const forWidth = (2 * Math.atan(Math.tan((85 * Math.PI) / 360) / aspect) * 180) / Math.PI
    cam.fov = Math.min(100, Math.max(68, forWidth))
    const prevFar = cam.far
    cam.near = 0.1
    // Innen reicht der Blick nicht weit; ein enger Tiefenbereich verhindert Flackern naher Flächen
    cam.far = 150
    cam.updateProjectionMatrix()
    return () => {
      cam.fov = prevFov
      cam.far = prevFar
      cam.updateProjectionMatrix()
    }
  }, [get, size])

  // Umschauen durch Ziehen (Maus und ein Finger), wie bei Panoramafotos: das Bild folgt dem Finger
  useEffect(() => {
    const el = gl.domElement
    let drag: { id: number; x: number; y: number } | null = null
    const down = (e: PointerEvent) => {
      if (drag) return
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    const move = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return
      const k = e.pointerType === 'touch' ? 0.0055 : 0.0042
      heading.current += (e.clientX - drag.x) * k
      pitch.current = Math.max(-1.2, Math.min(1.2, pitch.current + (e.clientY - drag.y) * k))
      drag.x = e.clientX
      drag.y = e.clientY
      // Umschauen während des Hineinflugs beendet den Flug; die Szene ist dann vollständig zu sehen
      if (fly.current) {
        fly.current = null
        landed.current?.()
      }
      input.stopFacing()
    }
    const up = (e: PointerEvent) => {
      if (drag?.id === e.pointerId) drag = null
    }
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        keys.current.add(k)
        if (k.startsWith('arrow')) e.preventDefault()
      }
    }
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase())
    const blur = () => keys.current.clear()
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    window.addEventListener('blur', blur)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('blur', blur)
    }
  }, [gl, input])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const k = keys.current
    const inp = input
    const { links: ways, basins: pools, blocked: closed, floorId: here } = live.current
    let fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + inp.stick.y
    let side = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + inp.stick.x
    const turn = (k.has('arrowright') || k.has('e') ? 1 : 0) - (k.has('arrowleft') || k.has('q') ? 1 : 0)
    heading.current -= turn * TURN * dt
    const jump = inp.takeJump()
    if (jump) {
      // Versetzen: neuer Standplatz und Blick, ohne Flug
      pos.current = { ...jump.pos }
      heading.current = jump.heading
      pitch.current = jump.pitch
      if (fly.current) landed.current?.()
      fly.current = null
      mode.current = { kind: 'floor' }
    }
    const m = mode.current
    if (fwd || side || turn) {
      inp.walkTo(null)
      inp.cancelClimb()
      if (m.kind === 'path') m.auto = 0
    } else if (inp.target && m.kind !== 'path') {
      // Zum angetippten Punkt laufen und dabei dorthin schauen
      const dx = inp.target.x - pos.current.x
      const dy = inp.target.y - pos.current.y
      const d = Math.hypot(dx, dy)
      if (d < (inp.route.length ? 0.25 : 0.08)) inp.arrive()
      else {
        const want = Math.atan2(dx, dy)
        let diff = want - heading.current
        diff = Math.atan2(Math.sin(diff), Math.cos(diff))
        heading.current += diff * Math.min(1, dt * 5)
        fwd = Math.min(1, d / 0.6)
        side = 0
      }
    }
    if (!inp.target && inp.face) {
      // Angekommen: zum Ziel (Hauspanel) drehen und den Blick leicht senken
      let diff = inp.face.heading - heading.current
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      heading.current += diff * Math.min(1, dt * 6)
      pitch.current += (inp.face.pitch - pitch.current) * Math.min(1, dt * 6)
      if (Math.abs(diff) < 0.01 && Math.abs(inp.face.pitch - pitch.current) < 0.01) inp.stopFacing()
    }
    const len = Math.hypot(fwd, side)
    if (len > 1) {
      fwd /= len
      side /= len
    }
    const speed = SPEED * (k.has('shift') ? 1.8 : 1)
    const h = heading.current
    // Gewünschter Schritt im Plan: vorwärts = (sin h, cos h), rechts = (-cos h, sin h)
    const move = {
      x: (Math.sin(h) * fwd - Math.cos(h) * side) * speed * dt,
      y: (Math.cos(h) * fwd + Math.sin(h) * side) * speed * dt,
    }
    const before = { ...pos.current }
    const open = (l: WalkLink) => !closed?.has(l.id)

    /** An einem Ende des Wegs angekommen: auf der Etage weiter, ins Becken oder auf die andere Etage */
    const reach = (end: PathEnd, at: Vec2) => {
      if (end.kind === 'basin') {
        const b = pools.find((x) => x.id === end.basinId)
        if (b) {
          mode.current = { kind: 'basin', basin: b }
          pos.current = b.clamp(at)
          return
        }
      } else if (end.floorId !== here) {
        mode.current = { kind: 'leaving' }
        pos.current = at
        live.current.onFloor?.({ floorId: end.floorId, pos: at, heading: heading.current, pitch: m.kind === 'path' && m.auto ? LEVEL_PITCH : pitch.current })
        return
      }
      mode.current = { kind: 'floor' }
      pos.current = at
    }
    /** Weg betreten; bei Klick auf „Treppe hoch“ usw. geht man von selbst */
    const board = (link: WalkLink, s: number, auto: number) => {
      mode.current = { kind: 'path', link, s, auto }
      inp.giveUp()
      inp.cancelClimb()
    }

    if (m.kind === 'path') {
      const at = pathAt(m.link, m.s)
      let ds: number
      if (m.auto) {
        ds = m.auto * SPEED * CLIMB * dt
        // In Gehrichtung schauen, beim Hinuntergehen etwas nach unten
        const dir = Math.atan2(at.tangent.x * m.auto, at.tangent.y * m.auto)
        let diff = dir - heading.current
        diff = Math.atan2(Math.sin(diff), Math.cos(diff))
        heading.current += diff * Math.min(1, dt * 4)
        const want = m.auto > 0 ? (m.link.kind === 'pool' ? -0.32 : 0.1) : -0.3
        pitch.current += (want - pitch.current) * Math.min(1, dt * 3)
      } else {
        ds = (move.x * at.tangent.x + move.y * at.tangent.y) * CLIMB
        if (Math.abs(fwd) > 0.2 && Math.abs(ds) > 1e-6) {
          // Auf der Wendeltreppe dreht sich der Blick mit der Lauflinie
          const sgn = Math.sign(ds)
          const dir = Math.atan2(at.tangent.x * sgn * Math.sign(fwd), at.tangent.y * sgn * Math.sign(fwd))
          let diff = dir - heading.current
          diff = Math.atan2(Math.sin(diff), Math.cos(diff))
          if (Math.abs(diff) < 1.3) heading.current += diff * Math.min(1, dt * 2.5)
        }
      }
      m.s += ds
      if (m.s <= 0) reach(m.link.start, pathAt(m.link, 0).pos)
      else if (m.s >= m.link.length) reach(m.link.end, pathAt(m.link, m.link.length).pos)
      else pos.current = pathAt(m.link, m.s).pos
      if (mode.current.kind !== 'path' && m.auto) inp.lookAt({ heading: heading.current, pitch: LEVEL_PITCH })
    } else if (m.kind === 'basin') {
      if (fwd || side) pos.current = m.basin.clamp({ x: pos.current.x + move.x, y: pos.current.y + move.y })
      const hit = enterLink(ways.filter(open), here, m.basin.id, pos.current, move)
      if (hit) board(hit.link, hit.s, 0)
    } else if (m.kind === 'floor') {
      if (fwd || side) {
        const next = { x: pos.current.x + move.x, y: pos.current.y + move.y }
        pos.current = collide(before, next, segments)
        if (area) pos.current = area(before, pos.current)
        const hit = enterLink(ways.filter(open), here, null, pos.current, move)
        if (hit) board(hit.link, hit.s, inp.climb?.linkId === hit.link.id ? (hit.s > 0 ? -1 : 1) : 0)
      }
    }
    // Bestellter Gang über einen Weg: am Einstieg angekommen, losgehen
    const want = inp.climb
    if (want && (mode.current.kind === 'floor' || mode.current.kind === 'basin')) {
      const link = ways.find((l) => l.id === want.linkId)
      const s = link ? (want.fromEnd ? link.length : 0) : 0
      const entry = link && pathAt(link, s).pos
      if (!link || !open(link)) inp.cancelClimb()
      else if (entry && Math.hypot(entry.x - pos.current.x, entry.y - pos.current.y) < 0.45) {
        const basinId = mode.current.kind === 'basin' ? mode.current.basin.id : null
        if (endIsHere(want.fromEnd ? link.end : link.start, here, basinId)) board(link, s, want.fromEnd ? -1 : 1)
        else inp.cancelClimb()
      } else if (!inp.target) inp.cancelClimb()
    }
    // Steckt man beim Auto-Laufen fest, Ziel aufgeben
    if (inp.target && mode.current.kind !== 'path' && (fwd || side) && Math.hypot(pos.current.x - before.x, pos.current.y - before.y) < 1e-4) inp.giveUp()

    // Augenhöhe: Etage, Stufe oder Beckenboden, weich nachgeführt; dazu ein leichtes Wippen beim Gehen
    const cur = mode.current
    const ground = cur.kind === 'path' ? pathAt(cur.link, cur.s).height : cur.kind === 'basin' ? cur.basin.depth : 0
    eyeY.current += (elevation + ground + EYE - eyeY.current) * Math.min(1, dt * 9)
    const walked = Math.hypot(pos.current.x - before.x, pos.current.y - before.y)
    stride.current = walked > 1e-4 ? stride.current + walked * 8.5 : stride.current * Math.max(0, 1 - dt * 4)
    const bob = walked > 1e-4 ? Math.sin(stride.current) * 0.014 : 0

    // Kamera: Blick nach (sin h, cos h) im Plan → in three: rotation.y = h + π
    const eye = new THREE.Vector3(pos.current.x, eyeY.current + bob, pos.current.y)
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch.current, heading.current + Math.PI, 0, 'YXZ'))
    const f = fly.current
    if (f) {
      f.t = Math.min(1, f.t + dt / 1.1)
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2
      camera.position.lerpVectors(f.fromPos, eye, e)
      camera.quaternion.slerpQuaternions(f.fromQ, q, e)
      if (f.t >= 1) {
        fly.current = null
        onLanded?.()
      }
    } else {
      camera.position.copy(eye)
      camera.quaternion.copy(q)
    }

    const now = performance.now()
    if (now - lastReport.current > 120) {
      lastReport.current = now
      const md = mode.current
      onPose({ pos: { ...pos.current }, heading: heading.current, mode: md.kind === 'basin' ? 'basin' : md.kind === 'floor' ? 'floor' : 'path', basinId: md.kind === 'basin' ? md.basin.id : undefined })
    }
  })

  return null
}
