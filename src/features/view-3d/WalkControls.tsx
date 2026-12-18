import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Vec2 } from '../../core/model'
import type { WalkInput } from './walkInput'
import { collide, type Segment } from '../../core/walk'

export interface Pose {
  pos: Vec2
  heading: number
}

export const EYE = 1.62
const SPEED = 1.5
const TURN = 1.9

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
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const pos = useRef<Vec2>({ ...start.pos })
  // heading: Blickrichtung in der Ebene, 0 = +y im Plan (= +z in 3D)
  const heading = useRef(start.heading)
  const pitch = useRef(-0.08)
  const keys = useRef(new Set<string>())
  const fly = useRef<{ t: number; fromPos: THREE.Vector3; fromQ: THREE.Quaternion } | null>(flyIn ? { t: 0, fromPos: camera.position.clone(), fromQ: camera.quaternion.clone() } : null)
  const lastReport = useRef(0)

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
      if (fly.current) fly.current = null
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
      fly.current = null
    }
    if (fwd || side || turn) {
      inp.walkTo(null)
    } else if (inp.target) {
      // Zum angetippten Punkt laufen und dabei dorthin schauen
      const dx = inp.target.x - pos.current.x
      const dy = inp.target.y - pos.current.y
      const d = Math.hypot(dx, dy)
      if (d < 0.08) inp.arrive()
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
    if (fwd || side) {
      const speed = SPEED * (k.has('shift') ? 1.8 : 1)
      const h = heading.current
      // vorwärts = (sin h, cos h), rechts = (-cos h, sin h) im Plan
      const next = {
        x: pos.current.x + (Math.sin(h) * fwd - Math.cos(h) * side) * speed * dt,
        y: pos.current.y + (Math.cos(h) * fwd + Math.sin(h) * side) * speed * dt,
      }
      const before = pos.current
      pos.current = collide(before, next, segments)
      if (area) pos.current = area(before, pos.current)
      // Steckt man beim Auto-Laufen fest, Ziel aufgeben
      if (inp.target && Math.hypot(pos.current.x - before.x, pos.current.y - before.y) < 1e-4) inp.arrive()
    }

    // Kamera: Blick nach (sin h, cos h) im Plan → in three: rotation.y = h + π
    const eye = new THREE.Vector3(pos.current.x, elevation + EYE, pos.current.y)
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
      onPose({ pos: { ...pos.current }, heading: heading.current })
    }
  })

  return null
}
