import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { POND_RIM, POOL_RIM } from '../../../core/structures'
import { POOL_STEPS } from '../../../core/climb'
import { Rod } from './Stairs'
import { approach, seeded, shared, tint, type ModelProps } from './common'
import { Std } from './Std'
import { Duck, Frog } from './Animals'

/**
 * Pool mit Rollabdeckung und Teich mit Enten. Beide sind in den Boden eingelassen: Boden und Gelände
 * haben dort ein Loch (siehe core/structures.ts), das Becken reicht nach unten.
 */

let stripes: THREE.CanvasTexture | null = null
/** Lamellen der Poolabdeckung: helle Fugen im Abstand von 7 cm (stilisiert) */
function slatTexture() {
  if (stripes) return stripes
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 8
  const g = c.getContext('2d')!
  g.fillStyle = '#5fb3ea'
  g.fillRect(0, 0, 64, 8)
  g.fillStyle = '#8fd0f5'
  g.fillRect(0, 0, 10, 8)
  g.fillStyle = '#3f8fc9'
  g.fillRect(60, 0, 4, 8)
  stripes = new THREE.CanvasTexture(c)
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping
  stripes.colorSpace = THREE.SRGBColorSpace
  return stripes
}

/** Wasseroberfläche mit sanften Wellen (Ellipse oder Rechteck) */
function WaterSurface({ w, d, y, round, color, opacity, glow = 0 }: { w: number; d: number; y: number; round?: boolean; color: string; opacity: number; glow?: number }) {
  const geo = useMemo(() => {
    const g = round ? new THREE.CircleGeometry(0.5, 48, 0, Math.PI * 2) : new THREE.PlaneGeometry(1, 1, 40, 20)
    return g
  }, [round])
  useEffect(() => () => geo.dispose(), [geo])
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array as Float32Array), [geo])
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const mesh = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    const g = mesh.current?.geometry
    if (round || !g) return
    const t = state.clock.elapsedTime
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3] * w
      const z = base[i * 3 + 1] * d
      pos.setZ(i, (Math.sin(x * 2.1 + t * 1.3) * 0.5 + Math.sin(z * 2.7 - t * 1.1) * 0.5 + Math.sin((x + z) * 4 + t * 2.2) * 0.25) * 0.006)
    }
    pos.needsUpdate = true
    g.computeVertexNormals()
    if (mat.current) mat.current.emissiveIntensity = 0.05 + glow * 0.6
  })
  return (
    <mesh ref={mesh} geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} scale={[w, d, 1]} receiveShadow>
      <meshStandardMaterial ref={mat} color={color} roughness={0.05} metalness={0.05} transparent opacity={opacity} emissive="#27c4ff" emissiveIntensity={0.05} envMapIntensity={1.4} depthWrite={false} />
    </mesh>
  )
}

export function Pool({ item, modern, selected, state, glow }: ModelProps) {
  const { w, d, h } = item.size
  const rim = POOL_RIM
  const iw = w - 2 * rim
  const id = d - 2 * rim
  const water = -0.12
  const stone = tint(modern, selected, '#f4f1ea', 'light')
  const tile = tint(modern, selected, '#86d7ea', 'mid')
  const tileDeep = tint(modern, selected, '#5cc2dc', 'mid')
  const band = tint(modern, selected, '#2b8fc4', 'dark')
  const wood = tint(modern, selected, '#c08b5c', 'mid')
  // Abdeckung: 0 = offen, 1 = ganz zu; fährt gleitend wie ein Rollladen
  const closure = state?.kind === 'cover' ? 1 - (state.position ?? 100) / 100 : 0
  const shown = useRef(closure)
  const cover = useRef<THREE.Mesh>(null)
  const roll = useRef<THREE.Mesh>(null)
  const tex = useMemo(() => {
    const t = slatTexture().clone()
    t.needsUpdate = true
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  const housing = 0.5
  const boards = Math.max(3, Math.round(d / 0.35))
  useFrame((_, dt) => {
    const before = shown.current
    shown.current = approach(shown.current, closure, 6, dt)
    const v = shown.current
    const len = Math.max(0.001, (iw - housing + rim) * v)
    if (cover.current) {
      cover.current.visible = v > 0.004
      cover.current.scale.set(len, 1, 1)
      cover.current.position.x = -iw / 2 + housing - rim + len / 2
      tex.repeat.set(len / 0.07, 1)
    }
    if (roll.current) {
      // Je weniger aufgewickelt, desto dünner die Rolle; sie dreht sich beim Fahren
      const r = 0.07 + 0.09 * (1 - v)
      roll.current.scale.set(r, 1, r)
      roll.current.rotation.y = 0
      roll.current.rotation.z += (v - before) * 40
    }
  })
  // Leiter an der langen Seite, in der Mitte (am Ende gegenüber der Rolle liegen die Stufen)
  const lx = 0
  const lz = -id / 2
  return (
    <group>
      {/* Randsteine */}
      {[-1, 1].map((s) => (
        <mesh key={`l${s}`} position={[0, 0.02, s * (d / 2 - rim / 2)]} castShadow receiveShadow>
          <boxGeometry args={[w, 0.04, rim]} />
          <Std c={stone} r={0.7} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`s${s}`} position={[s * (w / 2 - rim / 2), 0.02, 0]} castShadow receiveShadow>
          <boxGeometry args={[rim, 0.04, id]} />
          <Std c={stone} r={0.7} />
        </mesh>
      ))}
      {/* Beckenwände (3 mm vor der Lochkante, damit nichts flackert) und Boden */}
      {[-1, 1].map((s) => (
        <group key={`w${s}`}>
          <mesh position={[0, -h / 2, s * (id / 2 + 0.04 - 0.003)]} receiveShadow>
            <boxGeometry args={[iw + 0.16, h, 0.08]} />
            <Std c={tile} r={0.3} />
          </mesh>
          <mesh position={[s * (iw / 2 + 0.04 - 0.003), -h / 2, 0]} receiveShadow>
            <boxGeometry args={[0.08, h, id]} />
            <Std c={tile} r={0.3} />
          </mesh>
          {/* Dunkles Fliesenband an der Wasserlinie */}
          <mesh position={[0, -0.16, s * (id / 2 - 0.004)]}>
            <boxGeometry args={[iw - 0.01, 0.14, 0.004]} />
            <Std c={band} r={0.3} />
          </mesh>
          <mesh position={[s * (iw / 2 - 0.004), -0.16, 0]}>
            <boxGeometry args={[0.004, 0.14, id - 0.01]} />
            <Std c={band} r={0.3} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -h + 0.025, 0]} receiveShadow>
        <boxGeometry args={[iw, 0.05, id]} />
        <Std c={tileDeep} r={0.3} />
      </mesh>
      {/* Bahnmarkierung am Boden */}
      <mesh position={[0, -h + 0.052, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[iw - 1, 0.18]} />
        <Std c={band} r={0.4} />
      </mesh>
      {modern ? <WaterSurface w={iw} d={id} y={water} color="#38b6e0" opacity={0.72} glow={glow} /> : null}
      {/* Unterwasserscheinwerfer: leuchten mit dem Licht des Bereichs */}
      {[-1, 1].map((s) => (
        <mesh key={`lamp${s}`} position={[s * iw * 0.25, -0.45, id / 2 - 0.006]}>
          <circleGeometry args={[0.07, 24]} />
          <meshStandardMaterial color="#e8f8ff" emissive="#9fe8ff" emissiveIntensity={0.2 + glow * 3} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* Rollabdeckung: Lamellen auf dem Wasser, aufgerollt unter der Sitzbank */}
      <mesh ref={cover} position={[0, water + 0.018, 0]} visible={closure > 0} receiveShadow castShadow>
        <boxGeometry args={[1, 0.02, id - 0.02]} />
        <meshStandardMaterial map={tex} color={selected ? '#8fb0ff' : modern ? '#ffffff' : '#e4d8c6'} roughness={0.35} metalness={0.1} />
      </mesh>
      <mesh ref={roll} position={[-iw / 2 + housing / 2 - 0.02, -0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1, 1, id - 0.04, 28]} />
        <Std c={tint(modern, selected, '#4aa3df', 'mid')} r={0.4} />
      </mesh>
      {/* Sitzbank aus Holz über der Rolle */}
      <group position={[-w / 2 + (housing + rim) / 2, 0, 0]}>
        <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
          <boxGeometry args={[housing + rim, 0.06, d]} />
          <Std c={wood} r={0.6} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, 0.13, s * (d / 2 - 0.04)]} castShadow>
            <boxGeometry args={[housing + rim - 0.04, 0.18, 0.08]} />
            <Std c={wood} r={0.6} />
          </mesh>
        ))}
        {Array.from({ length: boards }, (_, i) => (
          <mesh key={i} position={[0, 0.284, -d / 2 + (d / boards) * (i + 0.5)]}>
            <boxGeometry args={[housing + rim - 0.02, 0.008, d / boards - 0.025]} />
            <Std c={tint(modern, selected, '#d09a68', 'light')} r={0.6} />
          </mesh>
        ))}
      </group>
      <PoolSteps iw={iw} id={id} depth={h} modern={modern} selected={selected} />
      {/* Leiter aus Edelstahl */}
      {[-0.22, 0.22].map((o) => (
        <group key={o}>
          <Rod from={[lx + o, -0.9, lz + 0.12]} to={[lx + o, 0.55, lz + 0.12]} r={0.02} color="#d9dde2" metal={0.9} />
          <Rod from={[lx + o, 0.55, lz + 0.12]} to={[lx + o, 0.55, lz - 0.12]} r={0.02} color="#d9dde2" metal={0.9} />
          <Rod from={[lx + o, 0.55, lz - 0.12]} to={[lx + o, 0.04, lz - 0.12]} r={0.02} color="#d9dde2" metal={0.9} />
        </group>
      ))}
      {[-0.25, -0.55, -0.85].map((y) => (
        <mesh key={y} position={[lx, y, lz + 0.12]}>
          <boxGeometry args={[0.44, 0.03, 0.08]} />
          <Std c="#d9dde2" r={0.25} m={0.9} />
        </mesh>
      ))}
    </group>
  )
}

/** Breite Treppe ins Becken (wie in core/climb.ts): weiße Stufen mit blauer Kante und Handlauf an der Seite */
function PoolSteps({ iw, id, depth, modern, selected }: { iw: number; id: number; depth: number; modern: boolean; selected: boolean }) {
  const { count, tread } = POOL_STEPS
  const rise = depth / (count + 1)
  const edge = iw / 2
  const stone = tint(modern, selected, '#eef6f8', 'light')
  const nose = tint(modern, selected, '#1d6fa8', 'dark')
  const steel = '#d9dde2'
  // Handlauf folgt den Stufenkanten in 90 cm Höhe
  const railTop = (x: number) => Math.min(0, -((edge - x) / tread) * rise) + 0.9
  const x0 = edge + 0.12
  const x1 = edge - count * tread + 0.1
  // Handlauf seitlich, damit die Mitte der Stufen frei bleibt
  const zr = id / 2 - 0.3
  return (
    <group>
      {Array.from({ length: count }, (_, i) => {
        const k = i + 1
        const top = -k * rise
        const xm = edge - (k - 0.5) * tread
        return (
          <group key={k}>
            {/* Stufenblock bis zum Beckenboden, 3 mm von den Beckenwänden weg */}
            <mesh position={[xm, (top - depth) / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[tread, depth + top, id - 0.006]} />
              <Std c={stone} r={0.35} />
            </mesh>
            {/* Dunkle Kante an der Vorderseite jeder Stufe, damit man sie unter Wasser sieht */}
            <mesh position={[edge - k * tread + 0.03, top + 0.002, 0]}>
              <boxGeometry args={[0.06, 0.004, id - 0.02]} />
              <Std c={nose} r={0.35} />
            </mesh>
          </group>
        )
      })}
      {/* Handlauf aus Edelstahl, schräg über die Stufen, mit zwei Pfosten */}
      <Rod from={[x0, railTop(edge), zr]} to={[x1, railTop(x1), zr]} r={0.022} color={steel} metal={0.9} />
      <Rod from={[x0, 0.02, zr]} to={[x0, railTop(edge) + 0.02, zr]} r={0.022} color={steel} metal={0.9} />
      <Rod from={[x1, -count * rise, zr]} to={[x1, railTop(x1) + 0.02, zr]} r={0.022} color={steel} metal={0.9} />
      <mesh position={[x0, 0.012, zr]}>
        <cylinderGeometry args={[0.045, 0.05, 0.024, 20]} />
        <Std c={steel} r={0.25} m={0.9} />
      </mesh>
    </group>
  )
}

export function Pond({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const rx = w / 2 - POND_RIM
  const rz = d / 2 - POND_RIM
  const water = -0.07
  const koi = item.shape === 'koi-pond'
  const stuff = useMemo(() => {
    const rnd = seeded(item.id)
    const count = Math.round((rx + rz) * 9)
    const stones = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + rnd() * 0.1
      const k = 1 + POND_RIM * 0.55 / Math.max(rx, rz)
      return { x: Math.cos(a) * rx * k, z: Math.sin(a) * rz * k, s: 0.09 + rnd() * 0.07, r: rnd() * 3, tone: rnd() }
    })
    const pads = Array.from({ length: 6 }, () => {
      const a = rnd() * Math.PI * 2
      const r = 0.45 + rnd() * 0.4
      return { x: Math.cos(a) * rx * r, z: Math.sin(a) * rz * r, s: 0.12 + rnd() * 0.08, rot: rnd() * 6, flower: rnd() > 0.5 }
    })
    const reeds = Array.from({ length: 9 }, () => {
      const a = -0.6 + rnd() * 0.9
      return { x: Math.cos(a) * rx * 0.9, z: Math.sin(a) * rz * 0.9, h: 0.6 + rnd() * 0.5, ph: rnd() * 6 }
    })
    // Fische: im Koiteich viele bunte Kois, im Ententeich ein paar Goldfische
    const palettes: [string, string][] = [
      ['#ff7a1f', '#fff6ec'],
      ['#ffffff', '#e8432c'],
      ['#ffb21f', '#ffffff'],
      ['#f04a2a', '#1f1f24'],
      ['#fff4e0', '#ff8a2a'],
      ['#ffd23f', '#ff6a1f'],
    ]
    const fishCount = koi ? 9 : 3
    const fish = Array.from({ length: fishCount }, (_, i) => ({
      r: 0.35 + rnd() * 0.5,
      depth: 0.08 + rnd() * 0.14,
      phase: rnd() * Math.PI * 2,
      speed: 0.18 + rnd() * 0.22,
      dir: rnd() > 0.35 ? 1 : -1,
      colors: koi ? palettes[i % palettes.length] : (['#ff8c1a', '#ffb347'] as [string, string]),
      size: koi ? 0.26 + rnd() * 0.12 : 0.12,
    }))
    return { stones, pads, reeds, fish }
  }, [item.id, rx, rz, koi])
  const bowl = shared('pond-bowl', () => new THREE.CylinderGeometry(1, 0.7, 1, 40, 1, true))
  const leaf = shared('lily-pad', () => new THREE.CircleGeometry(1, 24, 0.3, Math.PI * 2 - 0.3))
  const reedGroup = useRef<THREE.Group>(null)
  useFrame((st) => {
    const t = st.clock.elapsedTime
    reedGroup.current?.children.forEach((c, i) => {
      c.rotation.z = Math.sin(t * 1.3 + stuff.reeds[i].ph) * 0.06
    })
  })
  return (
    <group>
      {/* Mulde (innen sichtbar) und Grund */}
      <mesh geometry={bowl} position={[0, -h / 2, 0]} scale={[rx, h, rz]}>
        <Std c={tint(modern, selected, '#4b6b4f', 'dark')} r={1} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, -h + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[rx * 0.7, rz * 0.7, 1]}>
        <circleGeometry args={[1, 40]} />
        <Std c={tint(modern, selected, '#3d5a40', 'dark')} r={1} />
      </mesh>
      {modern && <WaterSurface w={rx * 2} d={rz * 2} y={water} round color={koi ? '#5fb8c9' : '#4aa6bd'} opacity={koi ? 0.5 : 0.85} />}
      {/* Kois schwimmen dicht unter der Oberfläche ihre Bahnen */}
      {stuff.fish.map((f, i) => (
        <Koi key={i} rx={rx * f.r} rz={rz * f.r} y={water - f.depth} phase={f.phase} speed={f.speed} dir={f.dir} colors={f.colors} size={f.size} modern={modern} selected={selected} />
      ))}
      {/* Randsteine */}
      {stuff.stones.map((s, i) => (
        <mesh key={i} position={[s.x, s.s * 0.35, s.z]} rotation={[s.r, s.r * 2, 0]} scale={[s.s * 1.3, s.s * 0.8, s.s]} castShadow receiveShadow>
          <icosahedronGeometry args={[1, 1]} />
          <Std c={tint(modern, selected, s.tone > 0.6 ? '#b7b2a8' : s.tone > 0.3 ? '#9d978c' : '#c9c3b8', 'mid')} r={0.95} />
        </mesh>
      ))}
      {/* Seerosenblätter mit Blüten */}
      {stuff.pads.map((p, i) => (
        <group key={i} position={[p.x, water + 0.006, p.z]} rotation={[0, p.rot, 0]}>
          <mesh geometry={leaf} rotation={[-Math.PI / 2, 0, 0]} scale={p.s}>
            <Std c={tint(modern, selected, '#5fa04a', 'mid')} r={0.6} side={THREE.DoubleSide} />
          </mesh>
          {p.flower &&
            Array.from({ length: 6 }, (_, k) => (
              <mesh key={k} position={[Math.cos((k / 6) * Math.PI * 2) * 0.035, 0.03, Math.sin((k / 6) * Math.PI * 2) * 0.035]} rotation={[0, -(k / 6) * Math.PI * 2, 0.7]} scale={[0.045, 0.018, 0.025]}>
                <sphereGeometry args={[1, 10, 8]} />
                <Std c={tint(modern, selected, '#f7a8c8', 'light')} r={0.6} />
              </mesh>
            ))}
          {p.flower && (
            <mesh position={[0, 0.035, 0]}>
              <sphereGeometry args={[0.02, 10, 8]} />
              <Std c="#ffd84a" r={0.6} />
            </mesh>
          )}
        </group>
      ))}
      {/* Schilf mit Rohrkolben, wiegt sich leicht */}
      <group ref={reedGroup}>
        {stuff.reeds.map((r, i) => (
          <group key={i} position={[r.x, water, r.z]}>
            <mesh position={[0, r.h / 2, 0]} castShadow>
              <cylinderGeometry args={[0.008, 0.012, r.h, 6]} />
              <Std c={tint(modern, selected, '#6f9a4a', 'mid')} r={0.8} />
            </mesh>
            {i % 2 === 0 && (
              <mesh position={[0, r.h - 0.08, 0]}>
                <capsuleGeometry args={[0.022, 0.1, 4, 8]} />
                <Std c={tint(modern, selected, '#7a5233', 'dark')} r={0.9} />
              </mesh>
            )}
          </group>
        ))}
      </group>
      {/* Zwei Enten ziehen ihre Runden, ein Frosch sitzt auf einem Seerosenblatt */}
      {!koi && [0, 1].map((k) => (
        <Duck key={k} rx={rx * 0.55} rz={rz * 0.5} y={water} phase={k * 2.4} speed={0.18 + k * 0.05} male={k === 0} modern={modern} selected={selected} />
      ))}
      {stuff.pads[0] && <Frog position={[stuff.pads[0].x, water + 0.01, stuff.pads[0].z]} modern={modern} selected={selected} />}
    </group>
  )
}

/** Ein Koi: Körper mit Flecken, wedelnder Schwanzflosse und Brustflossen; schwimmt eine Ellipse mit leichtem Schlängeln. */
function Koi({ rx, rz, y, phase, speed, dir, colors, size, modern, selected }: { rx: number; rz: number; y: number; phase: number; speed: number; dir: number; colors: [string, string]; size: number; modern: boolean; selected: boolean }) {
  const g = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const finL = useRef<THREE.Mesh>(null)
  const finR = useRef<THREE.Mesh>(null)
  const [base, spot] = colors
  useFrame((st) => {
    const t = st.clock.elapsedTime
    // Tempo schwankt: mal gleitet der Fisch, mal schwimmt er zügig
    const a = phase + dir * (t * speed + Math.sin(t * 0.37 + phase) * 0.5)
    const wob = 1 + Math.sin(t * 0.5 + phase * 3) * 0.08
    const x = Math.cos(a) * rx * wob
    const z = Math.sin(a) * rz * wob
    if (g.current) {
      g.current.position.set(x, y + Math.sin(t * 0.8 + phase) * 0.02, z)
      // Blickrichtung entlang der Bahn
      const tx = -Math.sin(a) * rx * dir
      const tz = Math.cos(a) * rz * dir
      g.current.rotation.y = Math.atan2(tx, tz) + Math.sin(t * 6 + phase) * 0.08
    }
    if (tail.current) tail.current.rotation.y = Math.sin(t * 7 + phase) * 0.5
    if (finL.current) finL.current.rotation.z = 0.5 + Math.sin(t * 5 + phase) * 0.3
    if (finR.current) finR.current.rotation.z = -0.5 - Math.sin(t * 5 + phase) * 0.3
  })
  const b = tint(modern, selected, base, 'light')
  const s2 = tint(modern, selected, spot, 'mid')
  return (
    <group ref={g} scale={size}>
      {/* Körper: gestreckte Kapsel, vorn runder Kopf */}
      <mesh rotation={[Math.PI / 2, 0, 0]} scale={[0.32, 1, 0.26]}>
        <capsuleGeometry args={[0.5, 0.9, 6, 14]} />
        <Std c={b} r={0.35} />
      </mesh>
      {/* Flecken auf dem Rücken */}
      <mesh position={[0.02, 0.1, 0.25]} scale={[0.13, 0.05, 0.2]}>
        <sphereGeometry args={[1, 12, 8]} />
        <Std c={s2} r={0.35} />
      </mesh>
      <mesh position={[-0.04, 0.09, -0.2]} scale={[0.11, 0.05, 0.16]}>
        <sphereGeometry args={[1, 12, 8]} />
        <Std c={s2} r={0.35} />
      </mesh>
      {/* Augen */}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.1, 0.05, 0.6]}>
          <sphereGeometry args={[0.03, 8, 6]} />
          <Std c="#111" r={0.2} />
        </mesh>
      ))}
      {/* Barteln */}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.07, -0.04, 0.72]} rotation={[0.6, 0, k * 0.5]}>
          <cylinderGeometry args={[0.006, 0.004, 0.12, 4]} />
          <Std c={b} r={0.5} />
        </mesh>
      ))}
      {/* Rückenflosse */}
      <mesh position={[0, 0.15, 0]} rotation={[0, Math.PI / 2, 0]} scale={[0.4, 0.1, 1]}>
        <circleGeometry args={[0.5, 12, 0, Math.PI]} />
        <Std c={s2} r={0.4} side={THREE.DoubleSide} opacity={0.85} />
      </mesh>
      {/* Brustflossen */}
      <mesh ref={finL} position={[0.16, -0.04, 0.32]} scale={[0.16, 0.02, 0.1]}>
        <sphereGeometry args={[1, 10, 6]} />
        <Std c={b} r={0.4} opacity={0.8} />
      </mesh>
      <mesh ref={finR} position={[-0.16, -0.04, 0.32]} scale={[0.16, 0.02, 0.1]}>
        <sphereGeometry args={[1, 10, 6]} />
        <Std c={b} r={0.4} opacity={0.8} />
      </mesh>
      {/* Schwanzflosse, zweigeteilt, wedelt */}
      <group ref={tail} position={[0, 0, -0.68]}>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[k * 0.08, 0, -0.14]} rotation={[0, k * 0.45, 0]} scale={[0.1, 0.025, 0.2]}>
            <sphereGeometry args={[1, 10, 6]} />
            <Std c={k > 0 ? s2 : b} r={0.4} opacity={0.85} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
