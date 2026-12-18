import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { seeded, shared, tint, type ModelProps } from './common'
import { Std } from './Std'

/**
 * Pflanzen: Blumenbeete und Blumenwiesen (viele Blüten als Instanzen, damit es flüssig bleibt),
 * Laub-, Apfel- und Kirschblütenbäume, Tannen, blühende Büsche, Hecken und Bäumchen im Kübel.
 */

const BLOOMS = ['#ff4d6d', '#ff8fab', '#ffd23f', '#ffffff', '#b388ff', '#ff9f1c', '#5aa9ff', '#ff5e5b', '#f7aef8', '#fff3b0']
const sphereLow = () => shared('sphere-low', () => new THREE.SphereGeometry(1, 10, 8))
const stemGeo = () => shared('stem', () => new THREE.CylinderGeometry(0.004, 0.005, 1, 5).translate(0, 0.5, 0))

interface Flower {
  x: number
  z: number
  h: number
  color: THREE.Color
  kind: 'daisy' | 'tulip' | 'ball'
  petals: number
  tilt: number
}

/** Ein Blütenfeld: Stiele, Blätter und Blüten in wenigen Zeichenaufrufen */
function FlowerField({ id, w, d, y0, maxH, density, modern, selected }: { id: string; w: number; d: number; y0: number; maxH: number; density: number; modern: boolean; selected: boolean }) {
  const flowers = useMemo(() => {
    const rnd = seeded(id)
    const n = Math.max(6, Math.round(w * d * density))
    const list: Flower[] = []
    for (let i = 0; i < n; i++) {
      const r = rnd()
      list.push({
        x: (rnd() - 0.5) * (w - 0.06),
        z: (rnd() - 0.5) * (d - 0.06),
        h: maxH * (0.45 + rnd() * 0.55),
        color: new THREE.Color(BLOOMS[Math.floor(rnd() * BLOOMS.length)]),
        kind: r < 0.55 ? 'daisy' : r < 0.85 ? 'tulip' : 'ball',
        petals: 5 + Math.floor(rnd() * 3),
        tilt: (rnd() - 0.5) * 0.3,
      })
    }
    return list
  }, [id, w, d, maxH, density])
  const petalCount = flowers.reduce((s, f) => s + (f.kind === 'daisy' ? f.petals : 1), 0)
  const stems = useRef<THREE.InstancedMesh>(null)
  const petals = useRef<THREE.InstancedMesh>(null)
  const centers = useRef<THREE.InstancedMesh>(null)
  const leaves = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const v = new THREE.Vector3()
    const s = new THREE.Vector3()
    let p = 0
    const clay = new THREE.Color('#efe9e0')
    const sel = new THREE.Color('#8fb0ff')
    flowers.forEach((f, i) => {
      const top = new THREE.Vector3(f.x + Math.sin(f.tilt) * f.h * 0.2, y0 + f.h, f.z)
      // Stiel
      e.set(0, 0, f.tilt * 0.4)
      m.compose(v.set(f.x, y0, f.z), q.setFromEuler(e), s.set(1, f.h, 1))
      stems.current?.setMatrixAt(i, m)
      // Zwei Blätter am Grund
      for (let k = 0; k < 2; k++) {
        e.set(0.9 * (k ? 1 : -1), i * 1.7, 0)
        m.compose(v.set(f.x, y0 + 0.03, f.z), q.setFromEuler(e), s.set(0.012, 0.004, 0.045))
        leaves.current?.setMatrixAt(i * 2 + k, m)
      }
      const color = selected ? sel : modern ? f.color : clay
      if (f.kind === 'daisy') {
        for (let k = 0; k < f.petals; k++) {
          const a = (k / f.petals) * Math.PI * 2 + i
          e.set(0, -a, 0.35)
          m.compose(v.set(top.x + Math.cos(a) * 0.022, top.y, top.z + Math.sin(a) * 0.022), q.setFromEuler(e), s.set(0.024, 0.006, 0.012))
          petals.current?.setMatrixAt(p, m)
          petals.current?.setColorAt(p++, color)
        }
      } else if (f.kind === 'tulip') {
        m.compose(v.set(top.x, top.y + 0.012, top.z), q.identity(), s.set(0.018, 0.03, 0.018))
        petals.current?.setMatrixAt(p, m)
        petals.current?.setColorAt(p++, color)
      } else {
        m.compose(v.set(top.x, top.y + 0.02, top.z), q.identity(), s.set(0.03, 0.03, 0.03))
        petals.current?.setMatrixAt(p, m)
        petals.current?.setColorAt(p++, color)
      }
      // Blütenmitte (bei Tulpen und Kugeln verborgen)
      m.compose(v.set(top.x, top.y + (f.kind === 'daisy' ? 0.006 : -0.05), top.z), q.identity(), s.setScalar(f.kind === 'daisy' ? 0.01 : 0.0001))
      centers.current?.setMatrixAt(i, m)
    })
    for (const r of [stems, petals, centers, leaves]) {
      if (!r.current) continue
      r.current.instanceMatrix.needsUpdate = true
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true
      r.current.computeBoundingSphere()
    }
  }, [flowers, y0, modern, selected])
  const green = tint(modern, selected, '#4f9a45', 'mid')
  return (
    <group>
      <instancedMesh ref={stems} args={[stemGeo(), undefined, flowers.length]} castShadow>
        <Std c={green} r={0.8} />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[sphereLow(), undefined, flowers.length * 2]}>
        <Std c={tint(modern, selected, '#5aa84a', 'mid')} r={0.8} />
      </instancedMesh>
      <instancedMesh ref={petals} args={[sphereLow(), undefined, petalCount]} castShadow>
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={centers} args={[sphereLow(), undefined, flowers.length]}>
        <Std c={tint(modern, selected, '#f4b400', 'mid')} r={0.7} />
      </instancedMesh>
    </group>
  )
}

/** Hochbeet mit Holzrahmen, Erde und bunten Blumen */
export function FlowerBed({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const border = Math.min(0.25, h * 0.45)
  const wood = tint(modern, selected, '#b07a4f', 'dark')
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <RoundedBox args={[w, border, 0.05]} radius={0.01} smoothness={2} position={[0, border / 2, s * (d / 2 - 0.025)]} castShadow receiveShadow>
            <Std c={wood} r={0.75} />
          </RoundedBox>
          <RoundedBox args={[0.05, border, d - 0.1]} radius={0.01} smoothness={2} position={[s * (w / 2 - 0.025), border / 2, 0]} castShadow receiveShadow>
            <Std c={wood} r={0.75} />
          </RoundedBox>
        </group>
      ))}
      <mesh position={[0, border - 0.04, 0]} receiveShadow>
        <boxGeometry args={[w - 0.1, 0.06, d - 0.1]} />
        <Std c={tint(modern, selected, '#5b4030', 'dark')} r={1} />
      </mesh>
      <FlowerField id={item.id} w={w - 0.1} d={d - 0.1} y0={border - 0.01} maxH={h - border} density={70} modern={modern} selected={selected} />
    </group>
  )
}

/** Blumenwiese ohne Rahmen, direkt im Rasen */
export function Flowers({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  return <FlowerField id={item.id} w={w} d={d} y0={0} maxH={h} density={45} modern={modern} selected={selected} />
}

/** Krone aus mehreren weichen Kugeln, wiegt sich leicht im Wind */
function Crown({ id, r, y, colors, extra, modern, selected }: { id: string; r: number; y: number; colors: string[]; extra?: { color: string; count: number; size: number }; modern: boolean; selected: boolean }) {
  const parts = useMemo(() => {
    const rnd = seeded(id + 'crown')
    const balls = [{ x: 0, y: 0, z: 0, s: r * 0.85, c: 0 }]
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd()
      balls.push({ x: Math.cos(a) * r * 0.5, y: (rnd() - 0.4) * r * 0.5, z: Math.sin(a) * r * 0.5, s: r * (0.45 + rnd() * 0.2), c: i % colors.length })
    }
    balls.push({ x: 0, y: r * 0.45, z: 0, s: r * 0.55, c: 1 % colors.length })
    const fruit = extra
      ? Array.from({ length: extra.count }, () => {
          const u = rnd() * Math.PI * 2
          const v = Math.acos(rnd() * 1.4 - 0.6)
          const k = r * (0.92 + rnd() * 0.1)
          return new THREE.Vector3(Math.cos(u) * Math.sin(v) * k, Math.cos(v) * k * 0.85, Math.sin(u) * Math.sin(v) * k)
        })
      : []
    return { balls, fruit }
  }, [id, r, colors.length, extra])
  const g = useRef<THREE.Group>(null)
  const phase = useMemo(() => seeded(id)() * 10, [id])
  useFrame((st) => {
    if (g.current) g.current.rotation.z = Math.sin(st.clock.elapsedTime * 0.6 + phase) * 0.015
  })
  const fruitRef = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    parts.fruit.forEach((p, i) => fruitRef.current?.setMatrixAt(i, m.makeScale(extra!.size, extra!.size, extra!.size).setPosition(p)))
    if (fruitRef.current) {
      fruitRef.current.instanceMatrix.needsUpdate = true
      fruitRef.current.computeBoundingSphere()
    }
  }, [parts, extra])
  return (
    <group ref={g} position={[0, y, 0]}>
      {parts.balls.map((b, i) => (
        <mesh key={i} position={[b.x, b.y, b.z]} scale={b.s} castShadow receiveShadow>
          <icosahedronGeometry args={[1, 2]} />
          <Std c={tint(modern, selected, colors[b.c], 'mid')} r={0.9} />
        </mesh>
      ))}
      {extra && parts.fruit.length > 0 && (
        <instancedMesh ref={fruitRef} args={[sphereLow(), undefined, parts.fruit.length]} castShadow>
          <Std c={tint(modern, selected, extra.color, 'light')} r={0.45} />
        </instancedMesh>
      )}
    </group>
  )
}

function Trunk({ h, r, modern, selected, branches = true }: { h: number; r: number; modern: boolean; selected: boolean; branches?: boolean }) {
  const bark = tint(modern, selected, '#7a5a40', 'dark')
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r * 0.7, r, h, 14]} />
        <Std c={bark} r={0.95} />
      </mesh>
      {branches &&
        [0.4, 2.5, 4.3].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * r * 1.6, h * (0.72 + i * 0.08), Math.sin(a) * r * 1.6]} rotation={[Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7]} castShadow>
            <cylinderGeometry args={[r * 0.25, r * 0.4, h * 0.35, 8]} />
            <Std c={bark} r={0.95} />
          </mesh>
        ))}
    </group>
  )
}

export function Tree({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  const kind = item.shape
  const r = w / 2
  const trunkH = h - r * 1.25
  const colors = kind === 'cherry-tree' ? ['#f7b6cf', '#f9c8da', '#f39dbd'] : kind === 'apple-tree' ? ['#5c9a43', '#6aaa4c', '#4f8c3b'] : ['#4f8f45', '#5fa452', '#3f7c3a']
  const extra = kind === 'apple-tree' ? { color: '#e23b3b', count: 34, size: 0.055 } : kind === 'cherry-tree' ? { color: '#ffffff', count: 40, size: 0.04 } : undefined
  // Unter dem Kirschbaum liegen Blütenblätter, unter dem Apfelbaum ein paar Äpfel
  const ground = useMemo(() => {
    const rnd = seeded(item.id + 'g')
    return Array.from({ length: kind === 'cherry-tree' ? 40 : kind === 'apple-tree' ? 4 : 0 }, () => {
      const a = rnd() * Math.PI * 2
      const d = rnd() * r
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, rot: rnd() * 6 }
    })
  }, [item.id, kind, r])
  return (
    <group>
      <Trunk h={trunkH + r * 0.4} r={Math.min(0.16, w * 0.05)} modern={modern} selected={selected} />
      <Crown id={item.id} r={r * 0.95} y={trunkH + r * 0.55} colors={colors} extra={extra} modern={modern} selected={selected} />
      {ground.map((g, i) =>
        kind === 'cherry-tree' ? (
          <mesh key={i} position={[g.x, 0.006, g.z]} rotation={[-Math.PI / 2, 0, g.rot]} scale={[0.025, 0.015, 1]}>
            <circleGeometry args={[1, 8]} />
            <Std c={tint(modern, selected, '#f9c8da', 'light')} r={0.8} />
          </mesh>
        ) : (
          <mesh key={i} geometry={sphereLow()} position={[g.x, 0.045, g.z]} scale={0.045} castShadow>
            <Std c={tint(modern, selected, '#e23b3b', 'light')} r={0.45} />
          </mesh>
        ),
      )}
    </group>
  )
}

export function Conifer({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  const tiers = 4
  return (
    <group>
      <Trunk h={h * 0.25} r={0.1} modern={modern} selected={selected} branches={false} />
      {Array.from({ length: tiers }, (_, i) => {
        const k = 1 - i / tiers
        const th = (h * 0.85) / tiers + 0.35
        return (
          <mesh key={i} position={[0, h * 0.18 + i * ((h * 0.75) / tiers) + th / 2, 0]} castShadow receiveShadow>
            <coneGeometry args={[(w / 2) * (0.35 + 0.65 * k), th, 18]} />
            <Std c={tint(modern, selected, i % 2 ? '#2f6b45' : '#357a4d', 'mid')} r={0.9} />
          </mesh>
        )
      })}
    </group>
  )
}

/** Blühender Busch (Hortensie): grüne Kugeln mit großen bunten Blütenbällen */
export function Bush({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const balls = useMemo(() => {
    const rnd = seeded(item.id)
    const color = ['#7fb3ff', '#ff9ccc', '#c9a7ff', '#ffffff'][Math.floor(rnd() * 4)]
    const leaves = Array.from({ length: 6 }, () => ({ x: (rnd() - 0.5) * w * 0.5, y: h * (0.35 + rnd() * 0.25), z: (rnd() - 0.5) * d * 0.5, s: Math.min(w, h) * (0.3 + rnd() * 0.12) }))
    const blooms = Array.from({ length: 9 }, () => {
      const a = rnd() * Math.PI * 2
      const up = 0.35 + rnd() * 0.5
      return { x: Math.cos(a) * w * 0.38, y: h * (0.4 + up * 0.5), z: Math.sin(a) * d * 0.38, s: 0.09 + rnd() * 0.05 }
    })
    return { color, leaves, blooms }
  }, [item.id, w, d, h])
  return (
    <group>
      {balls.leaves.map((b, i) => (
        <mesh key={i} position={[b.x, b.y, b.z]} scale={b.s} castShadow receiveShadow>
          <icosahedronGeometry args={[1, 2]} />
          <Std c={tint(modern, selected, i % 2 ? '#4f9446' : '#5ea653', 'mid')} r={0.9} />
        </mesh>
      ))}
      {balls.blooms.map((b, i) => (
        <mesh key={`b${i}`} position={[b.x, b.y, b.z]} scale={b.s} castShadow>
          <icosahedronGeometry args={[1, 1]} />
          <Std c={tint(modern, selected, balls.color, 'light')} r={0.8} flat />
        </mesh>
      ))}
    </group>
  )
}

/** Hecke: geschnittener Block mit weichen Kanten und leicht buschiger Oberseite */
export function Hedge({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const bumps = Math.max(2, Math.round(w / 0.45))
  const green = tint(modern, selected, '#3f8a46', 'mid')
  return (
    <group>
      <RoundedBox args={[w, h - 0.08, d]} radius={Math.min(0.12, d / 3)} smoothness={3} position={[0, (h - 0.08) / 2, 0]} castShadow receiveShadow>
        <Std c={green} r={0.95} />
      </RoundedBox>
      {Array.from({ length: bumps }, (_, i) => (
        <mesh key={i} position={[-w / 2 + (w / bumps) * (i + 0.5), h - 0.14, 0]} scale={[w / bumps / 1.6, 0.14, d / 2.1]} castShadow>
          <icosahedronGeometry args={[1, 2]} />
          <Std c={tint(modern, selected, i % 2 ? '#4a9750' : '#438f49', 'mid')} r={0.95} />
        </mesh>
      ))}
    </group>
  )
}

/** Zitronenbäumchen im Terrakottakübel */
export function PottedTree({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  return (
    <group>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[w * 0.38, w * 0.3, 0.5, 24]} />
        <Std c={tint(modern, selected, '#d0794c', 'mid')} r={0.85} />
      </mesh>
      <mesh position={[0, 0.48, 0]}>
        <torusGeometry args={[w * 0.37, 0.025, 8, 32]} />
        <Std c={tint(modern, selected, '#c26c42', 'mid')} r={0.85} />
      </mesh>
      <mesh position={[0, 0.49, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[w * 0.35, 24]} />
        <Std c="#5b4030" r={1} />
      </mesh>
      <mesh position={[0, 0.5 + h * 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.035, h * 0.45, 8]} />
        <Std c={tint(modern, selected, '#7a5a40', 'dark')} r={0.95} />
      </mesh>
      <Crown id={item.id} r={w * 0.55} y={h - w * 0.5} colors={['#4d8f42', '#5aa04d']} extra={{ color: '#ffd93b', count: 12, size: 0.035 }} modern={modern} selected={selected} />
    </group>
  )
}

/** Rasenstück (z. B. auf der Dachterrasse) mit leicht abgerundeter Kante */
export function Lawn({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  return (
    <RoundedBox args={[w, h, d]} radius={Math.min(0.02, h / 2.5)} smoothness={2} position={[0, h / 2, 0]} receiveShadow>
      <Std c={tint(modern, selected, '#79b65a', 'mid')} r={1} />
    </RoundedBox>
  )
}
