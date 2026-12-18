import { useMemo } from 'react'
import * as THREE from 'three'
import { stairRisers } from '../../../core/catalog'
import { spiralSweep } from '../../../core/structures'
import { shared, tint, type ModelProps } from './common'
import { Std } from './Std'

/**
 * Treppen in Blau: gerade Treppe mit geschlossenen Wangen und Geländer auf beiden Seiten,
 * Wendeltreppe mit Mittelsäule, Keilstufen, gewendeltem Handlauf und Brüstung oben am Treppenauge.
 * Lokal: Antritt vorne (+z), die Treppe steigt nach hinten (−z) bis zur Geschosshöhe.
 */

const BLUE = '#2f80ed'
const BLUE_LIGHT = '#8ec5ff'
const WHITE = '#f7f7f4'
const RAIL = '#1f5fbf'

/** Runder Stab zwischen zwei Punkten (Handlauf, Pfosten) */
export function Rod({ from, to, r, color, metal = 0 }: { from: [number, number, number]; to: [number, number, number]; r: number; color: string; metal?: number }) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    const len = dir.length()
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    return { pos: a.add(b).multiplyScalar(0.5), quat, len }
  }, [from, to])
  return (
    <mesh position={pos} quaternion={quat} castShadow>
      <cylinderGeometry args={[r, r, len, 12]} />
      <Std c={color} r={0.35} m={metal} />
    </mesh>
  )
}

export function StraightStairs({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const n = stairRisers(h)
  const rise = h / n
  const g = d / (n - 1)
  const tread = tint(modern, selected, BLUE, 'mid')
  const riserC = tint(modern, selected, BLUE_LIGHT, 'light')
  const white = tint(modern, selected, WHITE, 'light')
  const rail = tint(modern, selected, RAIL, 'dark')
  // Wange als Fläche in der Seitenansicht (z, y), von außen nach innen extrudiert
  const stringer = useMemo(() => {
    const top = (z: number) => rise + ((d / 2 - z) / g) * rise + 0.06
    const zTop = Math.max(-d / 2, d / 2 - ((h - 0.06 - rise) / rise) * g)
    const s = new THREE.Shape([
      new THREE.Vector2(d / 2, 0),
      new THREE.Vector2(d / 2, top(d / 2)),
      new THREE.Vector2(zTop, Math.min(h, top(zTop))),
      new THREE.Vector2(-d / 2, h),
      new THREE.Vector2(-d / 2, h - 0.32),
      new THREE.Vector2(d / 2 - (0.32 / rise) * g, 0),
    ])
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false })
    // Shape-Ebene (z, y) auf die Seitenwand drehen: Shape-x → lokal z, Extrusion → lokal x
    geo.rotateY(-Math.PI / 2)
    return geo
  }, [d, h, g, rise])
  const steps = Array.from({ length: n - 1 }, (_, i) => ({ y: (i + 1) * rise, z: d / 2 - g * (i + 0.5) }))
  const inner = w - 0.1
  const railH = 0.9
  const sides = [-1, 1]
  return (
    <group>
      {steps.map((s, i) => (
        <group key={i}>
          {/* Trittstufe mit 3 cm Überstand vorne */}
          <mesh position={[0, s.y - 0.025, s.z + 0.015]} castShadow receiveShadow>
            <boxGeometry args={[inner, 0.05, g + 0.03]} />
            <Std c={tread} r={0.45} />
          </mesh>
          {/* Setzstufe, etwas zurückgesetzt */}
          <mesh position={[0, s.y - rise / 2 - 0.025, s.z + g / 2 - 0.012]} receiveShadow>
            <boxGeometry args={[inner - 0.004, rise - 0.05, 0.02]} />
            <Std c={riserC} r={0.6} />
          </mesh>
        </group>
      ))}
      {sides.map((side) => (
        <group key={side}>
          <mesh geometry={stringer} position={[side < 0 ? -w / 2 + 0.05 : w / 2, 0, 0]} castShadow receiveShadow>
            <Std c={white} r={0.5} />
          </mesh>
          {/* Stäbe an jeder Stufe und Handlauf */}
          {steps.map((s, i) => (
            <Rod key={i} from={[side * (w / 2 - 0.025), s.y + 0.05, s.z]} to={[side * (w / 2 - 0.025), s.y + railH, s.z]} r={0.011} color={white} />
          ))}
          <Rod from={[side * (w / 2 - 0.025), steps[0].y + railH, steps[0].z + g / 2]} to={[side * (w / 2 - 0.025), steps[steps.length - 1].y + railH, steps[steps.length - 1].z - g / 2]} r={0.024} color={rail} />
        </group>
      ))}
    </group>
  )
}

/** Keilstufe der Wendeltreppe (um Winkel 0 zentriert, liegt flach, Oberkante bei y = 0) */
function wedge(r0: number, r1: number, a: number, t: number) {
  return shared(`wedge-${r0}-${r1}-${a.toFixed(4)}-${t}`, () => {
    const pt = (r: number, th: number) => new THREE.Vector2(Math.sin(th) * r, -Math.cos(th) * r)
    const s = new THREE.Shape()
    s.moveTo(pt(r0, -a / 2).x, pt(r0, -a / 2).y)
    const seg = 10
    for (let i = 0; i <= seg; i++) {
      const p = pt(r1, -a / 2 + (a * i) / seg)
      s.lineTo(p.x, p.y)
    }
    const e = pt(r0, a / 2)
    s.lineTo(e.x, e.y)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 })
    g.rotateX(-Math.PI / 2)
    g.translate(0, -t, 0)
    return g
  })
}

export function SpiralStairs({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  const R = w / 2
  const { start, end, steps } = spiralSweep(item)
  const rise = h / (steps + 1)
  const a = (end - start) / steps
  const tread = tint(modern, selected, BLUE, 'mid')
  const white = tint(modern, selected, WHITE, 'light')
  const rail = tint(modern, selected, RAIL, 'dark')
  const geo = wedge(0.05, R - 0.02, a + 0.03, 0.045)
  const list = Array.from({ length: steps }, (_, i) => ({ th: start + a * (i + 0.5), y: (i + 1) * rise }))
  const railR = R - 0.04
  const handrail = useMemo(() => {
    const pts = Array.from({ length: 48 }, (_, i) => {
      const t = i / 47
      const th = start + (end - start) * t
      return new THREE.Vector3(Math.sin(th) * railR, rise + t * (h - rise) + 0.9, Math.cos(th) * railR)
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.022, 10, false)
  }, [start, end, railR, rise, h])
  // Brüstung oben rund um das Treppenauge, nur dort offen, wo man ankommt
  const top = useMemo(() => {
    const from = end + 0.35
    const to = end + Math.PI * 2 - 0.25
    const ring = (y: number) => new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => {
      const th = from + ((to - from) * i) / 39
      return new THREE.Vector3(Math.sin(th) * (R + 0.02), y, Math.cos(th) * (R + 0.02))
    }))
    return { rail: new THREE.TubeGeometry(ring(h + 0.95), 80, 0.022, 10, false), posts: Array.from({ length: 14 }, (_, i) => from + ((to - from) * i) / 13) }
  }, [end, R, h])
  return (
    <group>
      <mesh position={[0, (h + 0.95) / 2, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.055, h + 0.95, 20]} />
        <Std c={white} r={0.4} />
      </mesh>
      {list.map((s, i) => (
        <group key={i} position={[0, s.y, 0]} rotation={[0, s.th, 0]}>
          <mesh geometry={geo} castShadow receiveShadow>
            <Std c={tread} r={0.45} />
          </mesh>
          <Rod from={[0, 0, railR]} to={[0, 0.9 + rise * 0.5, railR]} r={0.01} color={white} />
        </group>
      ))}
      <mesh geometry={handrail} castShadow>
        <Std c={rail} r={0.35} />
      </mesh>
      <mesh geometry={top.rail} castShadow>
        <Std c={rail} r={0.35} />
      </mesh>
      {top.posts.map((th, i) => (
        <Rod key={i} from={[Math.sin(th) * (R + 0.02), h, Math.cos(th) * (R + 0.02)]} to={[Math.sin(th) * (R + 0.02), h + 0.95, Math.cos(th) * (R + 0.02)]} r={0.011} color={white} />
      ))}
    </group>
  )
}
