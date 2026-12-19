import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { approach, seeded, shared, tint, type ModelProps } from './common'
import { Std } from './Std'

/**
 * Tiere der Weide und des Teichgartens, stilisiert aus runden Körpern wie Spielfiguren:
 * Lama, Alpaka, Esel und Zesel (Zebra und Esel), Pinguine auf der Eisscholle, ein Chamäleon,
 * das die Farbe wechselt, dazu Koppelzaun, Unterstand, Heuballen und Wassertrog.
 * Jedes Tier bewegt sich ein wenig: kauen, grasen, mit Ohren und Schwanz zucken, watscheln.
 */

type V3 = [number, number, number]
const sphere = () => shared('farm-sphere', () => new THREE.SphereGeometry(1, 24, 16))
const capsule = () => shared('farm-capsule', () => new THREE.CapsuleGeometry(0.5, 1, 6, 14))
const cone = () => shared('farm-cone', () => new THREE.ConeGeometry(1, 1, 16))
const cyl = () => shared('farm-cyl', () => new THREE.CylinderGeometry(1, 1, 1, 16))

function Ball({ p, s, c, r = 0.85, rot }: { p: V3; s: V3 | number; c: string; r?: number; rot?: V3 }) {
  return (
    <mesh geometry={sphere()} position={p} scale={s} rotation={rot} castShadow receiveShadow>
      <Std c={c} r={r} />
    </mesh>
  )
}

/** Stab (Bein, Hals) als Kapsel von a nach b */
function Limb({ a, b, r, c, rough = 0.85 }: { a: V3; b: V3; r: number; c: string; rough?: number }) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const dir = vb.clone().sub(va)
    const len = dir.length()
    return { pos: va.add(vb).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), len }
  }, [a, b])
  return (
    <mesh geometry={capsule()} position={pos} quaternion={quat} scale={[r * 2, Math.max(0.001, len - r * 2), r * 2]} castShadow receiveShadow>
      <Std c={c} r={rough} />
    </mesh>
  )
}

function Eye({ p, r = 0.022 }: { p: V3; r?: number }) {
  return (
    <group position={p}>
      <mesh geometry={sphere()} scale={r}>
        <Std c="#1b1612" r={0.15} />
      </mesh>
      <mesh geometry={sphere()} position={[r * 0.3, r * 0.4, r * 0.75]} scale={r * 0.32}>
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  )
}

// ---------------- Weidetiere ----------------

type Grazer = 'llama' | 'alpaca' | 'donkey' | 'zesel'

/** Maße in Metern für die Grundgröße; das Modell wird auf die Höhe des Möbels skaliert */
const BUILD: Record<Grazer, { h: number; body: V3; bodyY: number; leg: number; legR: number; neck: number; neckTilt: number; neckR: number; head: V3; snout: number; ear: number; earR: number; wool: number }> = {
  llama: { h: 1.85, body: [0.27, 0.27, 0.52], bodyY: 0.98, leg: 0.8, legR: 0.055, neck: 0.62, neckTilt: 0.12, neckR: 0.1, head: [0.09, 0.1, 0.13], snout: 0.12, ear: 0.17, earR: 0.035, wool: 1 },
  alpaca: { h: 1.45, body: [0.27, 0.27, 0.4], bodyY: 0.78, leg: 0.58, legR: 0.07, neck: 0.42, neckTilt: 0.1, neckR: 0.12, head: [0.1, 0.1, 0.11], snout: 0.08, ear: 0.1, earR: 0.03, wool: 1.4 },
  donkey: { h: 1.45, body: [0.25, 0.28, 0.52], bodyY: 0.86, leg: 0.68, legR: 0.06, neck: 0.42, neckTilt: 0.62, neckR: 0.13, head: [0.1, 0.11, 0.2], snout: 0.12, ear: 0.26, earR: 0.045, wool: 0 },
  zesel: { h: 1.5, body: [0.25, 0.28, 0.54], bodyY: 0.9, leg: 0.7, legR: 0.06, neck: 0.44, neckTilt: 0.6, neckR: 0.13, head: [0.1, 0.11, 0.2], snout: 0.12, ear: 0.24, earR: 0.045, wool: 0 },
}

/** Fellfarben je Tierart; Lamas und Alpakas bekommen je nach Tier verschiedene Farben */
function coat(kind: Grazer, rnd: () => number) {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length) % xs.length]
  switch (kind) {
    case 'llama':
      return pick([
        { body: '#f2eadb', patch: '#8a5a3c', face: '#f6f0e4', dark: '#5b3a26' },
        { body: '#c79a6b', patch: '#f4ece0', face: '#e9d6bb', dark: '#5b3a26' },
        { body: '#7d5537', patch: '#efe4d2', face: '#a07250', dark: '#3a2618' },
      ])
    case 'alpaca':
      return pick([
        { body: '#f6f1e7', patch: '#f6f1e7', face: '#f8f4ec', dark: '#4a3526' },
        { body: '#d8ad7c', patch: '#e9c9a0', face: '#e8c9a2', dark: '#4a3526' },
        { body: '#8c6446', patch: '#a77d5a', face: '#a77d5a', dark: '#2f2119' },
      ])
    case 'donkey':
      return { body: '#9b958e', patch: '#f1ece4', face: '#f1ece4', dark: '#3b3633' }
    case 'zesel':
      return { body: '#a08a72', patch: '#efe6d8', face: '#efe6d8', dark: '#211d1b' }
  }
}

function GrazerModel({ kind, item, modern, selected }: ModelProps & { kind: Grazer }) {
  const b = BUILD[kind]
  const scale = item.size.h / b.h
  const rnd = useMemo(() => seeded(item.id), [item.id])
  const col = useMemo(() => coat(kind, rnd), [kind, rnd])
  const phase = useMemo(() => rnd() * 20, [rnd])
  const body = tint(modern, selected, col.body, 'mid')
  const patch = tint(modern, selected, col.patch, 'light')
  const face = tint(modern, selected, col.face, 'light')
  const dark = tint(modern, selected, col.dark, 'dark')
  const hoof = tint(modern, selected, '#3a302a', 'dark')
  const [bx, by, bz] = b.body
  const shoulder: V3 = [0, b.bodyY + by * 0.45, bz * 0.72]
  const neckRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const jaw = useRef<THREE.Mesh>(null)
  const tail = useRef<THREE.Group>(null)
  const ears = useRef<THREE.Group[]>([])
  const torso = useRef<THREE.Group>(null)
  const graze = useRef(0)
  useFrame((st, dt) => {
    const t = st.clock.elapsedTime + phase
    // Etwa alle 14 s ein paar Sekunden grasen, sonst Kopf heben und umherschauen
    const grazing = Math.sin(t * 0.45) > 0.55
    graze.current = approach(graze.current, grazing ? 1 : 0, 1.6, dt)
    const g = graze.current
    if (neckRef.current) neckRef.current.rotation.x = b.neckTilt + g * (1.45 - b.neckTilt)
    if (headRef.current) {
      headRef.current.rotation.x = -b.neckTilt * 0.9 - g * 0.35 + Math.sin(t * 0.7) * 0.05
      headRef.current.rotation.y = (1 - g) * Math.sin(t * 0.33) * 0.5
    }
    // Kauen
    if (jaw.current) jaw.current.position.y = -b.head[1] * 0.55 - Math.abs(Math.sin(t * 5)) * 0.012
    if (tail.current) tail.current.rotation.z = Math.sin(t * 2.2) * 0.35 + Math.sin(t * 7.3) * 0.08
    if (torso.current) torso.current.scale.y = 1 + Math.sin(t * 1.4) * 0.015
    const flick = Math.max(0, Math.sin(t * 1.1) - 0.9) * 8
    ears.current.forEach((e, i) => e && (e.rotation.z = (i ? -1 : 1) * (0.15 + flick * 0.3)))
  })
  const legs: [number, number][] = [
    [-bx * 0.55, bz * 0.62],
    [bx * 0.55, bz * 0.62],
    [-bx * 0.55, -bz * 0.62],
    [bx * 0.55, -bz * 0.62],
  ]
  const legTop = b.bodyY - by * 0.4
  const fluffy = b.wool > 0
  const stripes = kind === 'zesel'
  return (
    <group scale={scale}>
      <group ref={torso}>
        <Ball p={[0, b.bodyY, 0]} s={[bx, by, bz]} c={body} r={fluffy ? 1 : 0.8} />
        {/* Wolle: viele kleine Bällchen machen das Fell flauschig */}
        {fluffy &&
          Array.from({ length: 16 }, (_, i) => {
            const a = (i / 16) * Math.PI * 2
            const ring = i % 2
            return <Ball key={i} p={[Math.cos(a) * bx * 0.82, b.bodyY + Math.sin(a) * by * 0.55 + ring * 0.05, ((i % 4) - 1.5) * bz * 0.42]} s={bx * 0.33 * b.wool * 0.75} c={i % 5 === 0 ? patch : body} r={1} />
          })}
        {!fluffy && <Ball p={[0, b.bodyY - by * 0.35, 0]} s={[bx * 0.8, by * 0.6, bz * 0.85]} c={patch} />}
        {/* Fleck auf dem Rücken (Lama) */}
        {kind === 'llama' && <Ball p={[bx * 0.25, b.bodyY + by * 0.55, -bz * 0.2]} s={[bx * 0.6, by * 0.35, bz * 0.45]} c={patch} r={1} />}
        {/* Esel und Zesel: dunkles Schulterkreuz */}
        {!fluffy && <Ball p={[0, b.bodyY + by * 0.92, bz * 0.45]} s={[bx * 0.75, 0.02, 0.035]} c={dark} />}
        {!fluffy && <Ball p={[0, b.bodyY + by * 0.95, 0]} s={[0.025, 0.02, bz * 0.9]} c={dark} />}
        {/* Zesel: Zebrastreifen am Hinterteil */}
        {stripes &&
          [0, 1, 2, 3].map((i) => (
            <mesh key={i} position={[0, b.bodyY + 0.02, -bz * (0.4 + i * 0.14)]} rotation={[0.2 + i * 0.12, 0, 0]} scale={[bx * (1.02 - i * 0.07), by * (1.02 - i * 0.1), 0.02]} geometry={sphere()}>
              <Std c={dark} r={0.8} />
            </mesh>
          ))}
      </group>
      {/* Beine mit Hufen; Zesel mit Zebrastreifen */}
      {legs.map(([x, z], i) => (
        <group key={i}>
          <Limb a={[x, legTop + 0.05, z]} b={[x, 0.06, z + (i < 2 ? 0.02 : -0.02)]} r={b.legR * (fluffy ? 1.25 : 1)} c={stripes ? patch : body} />
          {fluffy && <Ball p={[x, legTop - 0.02, z]} s={[b.legR * 2.2, b.leg * 0.22, b.legR * 2.2]} c={body} r={1} />}
          {stripes &&
            Array.from({ length: 6 }, (_, k) => (
              <mesh key={k} geometry={cyl()} position={[x, 0.14 + k * (legTop - 0.2) / 6, z]} scale={[b.legR * 1.07, 0.035, b.legR * 1.07]}>
                <Std c={dark} r={0.8} />
              </mesh>
            ))}
          <mesh geometry={cyl()} position={[x, 0.035, z + (i < 2 ? 0.02 : -0.02)]} scale={[b.legR * 1.15, 0.07, b.legR * 1.15]} castShadow>
            <Std c={hoof} r={0.6} />
          </mesh>
        </group>
      ))}
      {/* Hals mit Kopf: neigt sich zum Grasen */}
      <group ref={neckRef} position={shoulder}>
        <Limb a={[0, 0, 0]} b={[0, b.neck, 0]} r={b.neckR} c={body} rough={fluffy ? 1 : 0.85} />
        {fluffy && <Ball p={[0, b.neck * 0.45, 0.02]} s={[b.neckR * 1.25, b.neck * 0.45, b.neckR * 1.3]} c={body} r={1} />}
        {/* Mähne */}
        {!fluffy && (
          <mesh geometry={capsule()} position={[0, b.neck * 0.55, -b.neckR * 0.75]} scale={[0.04, b.neck * 0.9, 0.06]}>
            <Std c={dark} r={0.95} />
          </mesh>
        )}
        {stripes &&
          [0, 1, 2, 3].map((k) => (
            <mesh key={k} geometry={cyl()} position={[0, b.neck * (0.15 + k * 0.2), 0]} scale={[b.neckR * 1.03, 0.025, b.neckR * 1.03]}>
              <Std c={dark} r={0.8} />
            </mesh>
          ))}
        <group ref={headRef} position={[0, b.neck + 0.02, 0]}>
          <Ball p={[0, 0, b.head[2] * 0.35]} s={b.head} c={face} />
          {/* Schnauze */}
          <Ball p={[0, -b.head[1] * 0.3, b.head[2] * 0.35 + b.snout * 0.8]} s={[b.head[0] * 0.75, b.head[1] * 0.6, b.snout * 0.75]} c={kind === 'donkey' || kind === 'zesel' ? patch : face} />
          <mesh ref={jaw} geometry={sphere()} position={[0, -b.head[1] * 0.55, b.head[2] * 0.35 + b.snout * 0.6]} scale={[b.head[0] * 0.55, b.head[1] * 0.3, b.snout * 0.55]}>
            <Std c={face} r={0.85} />
          </mesh>
          {/* Nüstern */}
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={sphere()} position={[s * b.head[0] * 0.28, -b.head[1] * 0.25, b.head[2] * 0.35 + b.snout * 1.5]} scale={[0.012, 0.008, 0.006]}>
              <Std c="#2a211c" r={0.3} />
            </mesh>
          ))}
          <Eye p={[-b.head[0] * 0.72, b.head[1] * 0.25, b.head[2] * 0.55]} r={0.02} />
          <Eye p={[b.head[0] * 0.72, b.head[1] * 0.25, b.head[2] * 0.55]} r={0.02} />
          {/* Alpaka: dicker Wollschopf */}
          {kind === 'alpaca' && <Ball p={[0, b.head[1] * 0.9, b.head[2] * 0.1]} s={[b.head[0] * 1.15, b.head[1] * 0.8, b.head[2] * 1.1]} c={patch} r={1} />}
          {kind === 'llama' && <Ball p={[0, b.head[1] * 0.8, b.head[2] * 0.05]} s={[b.head[0] * 0.7, b.head[1] * 0.4, b.head[2] * 0.6]} c={patch} r={1} />}
          {/* Ohren: Lama bananenförmig, Esel lang */}
          {[-1, 1].map((s, i) => (
            <group key={s} ref={(g) => void (g && (ears.current[i] = g))} position={[s * b.head[0] * 0.55, b.head[1] * 0.75, b.head[2] * 0.05]}>
              <mesh geometry={capsule()} position={[s * 0.01, b.ear * 0.5, 0]} rotation={[0, 0, kind === 'llama' ? -s * 0.12 : s * 0.25]} scale={[b.earR * 2, b.ear, b.earR * 1.2]} castShadow>
                <Std c={kind === 'zesel' || kind === 'donkey' ? body : face} r={0.85} />
              </mesh>
              {(kind === 'donkey' || kind === 'zesel') && (
                <mesh geometry={capsule()} position={[s * 0.01, b.ear * 0.55, 0.012]} rotation={[0, 0, s * 0.25]} scale={[b.earR * 1.2, b.ear * 0.75, b.earR * 0.5]}>
                  <Std c={patch} r={0.85} />
                </mesh>
              )}
              {(kind === 'donkey' || kind === 'zesel') && (
                <mesh geometry={sphere()} position={[s * (0.01 + b.ear * 0.22), b.ear * 1.02, 0]} scale={[b.earR * 0.9, b.earR * 1.3, b.earR * 0.7]}>
                  <Std c={dark} r={0.85} />
                </mesh>
              )}
            </group>
          ))}
        </group>
      </group>
      {/* Schwanz */}
      <group ref={tail} position={[0, b.bodyY + by * 0.35, -bz * 0.95]}>
        {fluffy ? (
          <Ball p={[0, 0.02, -0.05]} s={[0.06, 0.09, 0.07]} c={body} r={1} />
        ) : (
          <>
            <Limb a={[0, 0, 0]} b={[0, -0.42, -0.08]} r={0.018} c={body} />
            <mesh geometry={capsule()} position={[0, -0.47, -0.09]} scale={[0.05, 0.12, 0.05]}>
              <Std c={dark} r={0.95} />
            </mesh>
          </>
        )}
      </group>
    </group>
  )
}

export const Llama = (p: ModelProps) => <GrazerModel {...p} kind="llama" />
export const Alpaca = (p: ModelProps) => <GrazerModel {...p} kind="alpaca" />
export const Donkey = (p: ModelProps) => <GrazerModel {...p} kind="donkey" />
export const Zesel = (p: ModelProps) => <GrazerModel {...p} kind="zesel" />

// ---------------- Pinguine ----------------

function Penguin({ x, z, rot, size, phase, baby, modern, selected }: { x: number; z: number; rot: number; size: number; phase: number; baby?: boolean; modern: boolean; selected: boolean }) {
  const black = tint(modern, selected, baby ? '#8d939c' : '#20242c', 'dark')
  const white = tint(modern, selected, baby ? '#dfe3e8' : '#f7f8fa', 'light')
  const orange = tint(modern, selected, '#ff9b2e', 'mid')
  const yellow = tint(modern, selected, '#ffd34d', 'light')
  const root = useRef<THREE.Group>(null)
  const wings = useRef<THREE.Group[]>([])
  const head = useRef<THREE.Group>(null)
  useFrame((st) => {
    const t = st.clock.elapsedTime + phase
    // Watscheln: hin und her wiegen, gelegentlich mit den Flügeln schlagen
    if (root.current) {
      root.current.rotation.z = Math.sin(t * 3) * 0.08
      root.current.position.y = Math.abs(Math.sin(t * 3)) * 0.01
    }
    const flap = Math.max(0, Math.sin(t * 0.8) - 0.75) * 4
    wings.current.forEach((w, i) => w && (w.rotation.z = (i ? -1 : 1) * (0.15 + flap * (0.6 + Math.sin(t * 18) * 0.4))))
    if (head.current) head.current.rotation.y = Math.sin(t * 0.6) * 0.6
  })
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]} scale={size}>
      <group ref={root}>
        <Ball p={[0, 0.25, 0]} s={[0.15, 0.24, 0.13]} c={black} r={0.5} />
        <Ball p={[0, 0.23, 0.04]} s={[0.12, 0.2, 0.11]} c={white} r={0.6} />
        <group ref={head} position={[0, 0.47, 0]}>
          <Ball p={[0, 0, 0]} s={[0.1, 0.1, 0.1]} c={black} r={0.5} />
          <Ball p={[0, -0.02, 0.04]} s={[0.075, 0.07, 0.07]} c={white} r={0.6} />
          {!baby && [-1, 1].map((s) => <Ball key={s} p={[s * 0.07, 0.0, 0.02]} s={[0.02, 0.035, 0.02]} c={yellow} />)}
          <mesh geometry={cone()} position={[0, -0.01, 0.12]} rotation={[Math.PI / 2, 0, 0]} scale={[0.022, 0.06, 0.018]}>
            <Std c={orange} r={0.5} />
          </mesh>
          <Eye p={[-0.04, 0.025, 0.085]} r={0.012} />
          <Eye p={[0.04, 0.025, 0.085]} r={0.012} />
        </group>
        {[-1, 1].map((s, i) => (
          <group key={s} ref={(g) => void (g && (wings.current[i] = g))} position={[s * 0.14, 0.36, 0]}>
            <Ball p={[s * 0.015, -0.1, 0]} s={[0.02, 0.12, 0.06]} c={black} r={0.5} />
          </group>
        ))}
        {[-1, 1].map((s) => (
          <Ball key={s} p={[s * 0.05, 0.015, 0.06]} s={[0.04, 0.015, 0.06]} c={orange} r={0.6} />
        ))}
      </group>
    </group>
  )
}

/** Eisscholle mit Pinguinfamilie: drei Große und ein flauschiges Küken */
export function Penguins({ item, modern, selected }: ModelProps) {
  const { w, d } = item.size
  const ice = tint(modern, selected, '#eaf6fb', 'light')
  const iceSide = tint(modern, selected, '#bfe3f2', 'mid')
  const floe = useMemo(() => {
    const rnd = seeded(item.id)
    const pts = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2
      const r = 0.82 + rnd() * 0.18
      return new THREE.Vector2(Math.cos(a) * (w / 2) * r, Math.sin(a) * (d / 2) * r)
    })
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.04, bevelSegments: 2 })
    g.rotateX(-Math.PI / 2)
    return g
  }, [item.id, w, d])
  const k = Math.min(1, (item.size.h - 0.1) / 0.6)
  return (
    <group>
      <mesh geometry={floe} position={[0, 0.0, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={ice} roughness={0.25} metalness={0.05} emissive={iceSide} emissiveIntensity={0.08} />
      </mesh>
      {/* Kleine Schneehügel */}
      <Ball p={[-w * 0.25, 0.14, -d * 0.15]} s={[0.22, 0.08, 0.18]} c={ice} r={0.4} />
      <Ball p={[w * 0.3, 0.14, d * 0.2]} s={[0.15, 0.06, 0.12]} c={ice} r={0.4} />
      <group position={[0, 0.15, 0]} scale={k}>
        <Penguin x={-0.3} z={0.05} rot={0.4} size={1.1} phase={0} modern={modern} selected={selected} />
        <Penguin x={0.1} z={-0.2} rot={-0.3} size={1} phase={1.7} modern={modern} selected={selected} />
        <Penguin x={0.42} z={0.12} rot={-0.9} size={0.95} phase={3.1} modern={modern} selected={selected} />
        <Penguin x={-0.02} z={0.22} rot={0.2} size={0.55} phase={0.9} baby modern={modern} selected={selected} />
      </group>
    </group>
  )
}

// ---------------- Chamäleon ----------------

/** Chamäleon auf einem Ast über einem Baumstumpf: wechselt langsam die Farbe, rollt die Augen, schnappt mit der Zunge */
export function Chameleon({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  const bark = tint(modern, selected, '#7a5534', 'dark')
  const leaf = tint(modern, selected, '#5fae4e', 'mid')
  const stumpH = h * 0.55
  const branch = useMemo(() => {
    const pts = [new THREE.Vector3(0, stumpH - 0.05, 0), new THREE.Vector3(w * 0.12, stumpH + 0.15, 0), new THREE.Vector3(w * 0.32, stumpH + 0.24, 0.02), new THREE.Vector3(w * 0.48, stumpH + 0.3, -0.02)]
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.028, 8, false)
  }, [w, stumpH])
  const tailGeo = useMemo(() => {
    const pts = Array.from({ length: 30 }, (_, i) => {
      const t = i / 29
      const a = t * Math.PI * 2.6
      const r = 0.07 * (1 - t * 0.8)
      return new THREE.Vector3(-0.08 - t * 0.05 + Math.sin(a) * r * 0.4, -Math.cos(a) * r + r - t * 0.04, 0)
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.012, 8, false)
  }, [])
  const mat = useRef<THREE.MeshStandardMaterial[]>([])
  const eyes = useRef<THREE.Group[]>([])
  const tongue = useRef<THREE.Mesh>(null)
  const colors = useMemo(() => ['#5cc95a', '#2fb5a4', '#e8a33a', '#d9553f', '#7bd14a'].map((c) => new THREE.Color(c)), [])
  const cur = useMemo(() => new THREE.Color(), [])
  useFrame((st) => {
    const t = st.clock.elapsedTime
    // Farbwechsel: langsam von einer Farbe zur nächsten
    const f = (t / 4) % colors.length
    const i = Math.floor(f)
    cur.copy(colors[i]).lerp(colors[(i + 1) % colors.length], f - i)
    if (modern && !selected) mat.current.forEach((m) => m && m.color.copy(cur))
    // Augen drehen sich unabhängig voneinander
    eyes.current.forEach((e, k) => e && (e.rotation.y = Math.sin(t * (0.9 + k * 0.6) + k * 2) * 0.9))
    // Ab und zu schnellt die Zunge heraus
    const snap = Math.max(0, Math.sin(t * 0.7) - 0.97) * 33
    if (tongue.current) {
      tongue.current.scale.x = 0.001 + snap * 0.18
      tongue.current.position.x = 0.13 + snap * 0.09
    }
  })
  const skin = (k: number) => (m: THREE.MeshStandardMaterial | null) => void (m && (mat.current[k] = m))
  const base = tint(modern, selected, '#5cc95a', 'mid')
  const crest = tint(modern, selected, '#3d8a3a', 'dark')
  return (
    <group>
      {/* Baumstumpf mit Jahresringen */}
      <mesh geometry={cyl()} position={[0, stumpH / 2, 0]} scale={[0.14, stumpH, 0.14]} castShadow receiveShadow>
        <Std c={bark} r={0.95} />
      </mesh>
      <mesh position={[0, stumpH + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.03, 0.13, 24]} />
        <Std c={tint(modern, selected, '#d7b07a', 'light')} r={0.9} />
      </mesh>
      <mesh geometry={branch} castShadow>
        <Std c={bark} r={0.95} />
      </mesh>
      {/* Blätter am Ast */}
      {[0.3, 0.42, 0.5].map((x, i) => (
        <mesh key={i} geometry={sphere()} position={[w * x, stumpH + 0.32 + i * 0.02, (i - 1) * 0.06]} rotation={[0.4 * i, 0.6, 0.3]} scale={[0.06, 0.012, 0.035]} castShadow>
          <Std c={leaf} r={0.7} />
        </mesh>
      ))}
      {/* Chamäleon auf dem Ast */}
      <group position={[w * 0.28, stumpH + 0.28, 0.0]} rotation={[0, 0, 0.22]}>
        <mesh geometry={sphere()} position={[0, 0.05, 0]} scale={[0.11, 0.065, 0.035]} castShadow>
          <meshStandardMaterial ref={skin(0)} color={base} roughness={0.55} />
        </mesh>
        {/* Rückenkamm */}
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} geometry={cone()} position={[-0.08 + i * 0.026, 0.11 - Math.abs(i - 3) * 0.006, 0]} scale={[0.008, 0.022, 0.006]}>
            <Std c={crest} r={0.6} />
          </mesh>
        ))}
        {/* Kopf mit Helm */}
        <mesh geometry={sphere()} position={[0.12, 0.07, 0]} scale={[0.045, 0.04, 0.03]}>
          <meshStandardMaterial ref={skin(1)} color={base} roughness={0.55} />
        </mesh>
        <mesh geometry={cone()} position={[0.105, 0.115, 0]} rotation={[0, 0, 0.5]} scale={[0.02, 0.05, 0.016]}>
          <meshStandardMaterial ref={skin(2)} color={base} roughness={0.55} />
        </mesh>
        {/* Kugelaugen, die einzeln umherrollen */}
        {[-1, 1].map((s, k) => (
          <group key={s} ref={(g) => void (g && (eyes.current[k] = g))} position={[0.135, 0.085, s * 0.027]}>
            <mesh geometry={sphere()} scale={0.016}>
              <meshStandardMaterial ref={skin(3 + k)} color={base} roughness={0.55} />
            </mesh>
            <mesh geometry={sphere()} position={[0.012, 0.002, s * 0.006]} scale={0.006}>
              <Std c="#141414" r={0.2} />
            </mesh>
          </group>
        ))}
        {/* Zunge */}
        <mesh ref={tongue} geometry={cyl()} position={[0.13, 0.055, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.004, 0.001, 0.004]}>
          <Std c="#f07ca0" r={0.5} />
        </mesh>
        {/* Beine greifen den Ast */}
        {[
          [0.06, 1],
          [0.06, -1],
          [-0.06, 1],
          [-0.06, -1],
        ].map(([x, s], i) => (
          <mesh key={i} geometry={capsule()} position={[x, 0.0, s * 0.03]} rotation={[s * 0.5, 0, 0]} scale={[0.014, 0.05, 0.014]}>
            <meshStandardMaterial ref={skin(5 + i)} color={base} roughness={0.55} />
          </mesh>
        ))}
        {/* Eingerollter Schwanz */}
        <mesh geometry={tailGeo} position={[-0.02, 0.04, 0]}>
          <meshStandardMaterial ref={skin(9)} color={base} roughness={0.55} />
        </mesh>
      </group>
    </group>
  )
}

// ---------------- Koppel ----------------

/** Koppelzaun aus Holz: drei Pfosten und zwei Querlatten */
export function RailFence({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  const wood = tint(modern, selected, '#a8774a', 'mid')
  const post = tint(modern, selected, '#80583a', 'dark')
  const posts = [-w / 2 + 0.05, 0, w / 2 - 0.05]
  return (
    <group>
      {posts.map((x) => (
        <group key={x}>
          <mesh geometry={cyl()} position={[x, h / 2, 0]} scale={[0.055, h, 0.055]} castShadow receiveShadow>
            <Std c={post} r={0.9} />
          </mesh>
          <mesh geometry={cone()} position={[x, h + 0.03, 0]} scale={[0.058, 0.06, 0.058]} castShadow>
            <Std c={post} r={0.9} />
          </mesh>
        </group>
      ))}
      {[0.38, 0.78].map((k) => (
        <mesh key={k} position={[0, h * k, 0.045]} castShadow receiveShadow>
          <boxGeometry args={[w, 0.09, 0.035]} />
          <Std c={wood} r={0.85} />
        </mesh>
      ))}
    </group>
  )
}

/** Offener Unterstand mit Satteldach, Heuraufe und Heu */
export function Shelter({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const wood = tint(modern, selected, '#b5824f', 'mid')
  const dark = tint(modern, selected, '#7d5534', 'dark')
  const roof = tint(modern, selected, '#c8463a', 'mid')
  const hay = tint(modern, selected, '#e8c45c', 'light')
  const eave = h - 0.55
  const boards = Math.round(w / 0.2)
  const pitch = Math.atan2(0.55, d / 2 + 0.2)
  const slope = Math.hypot(0.55, d / 2 + 0.2)
  return (
    <group>
      {/* Pfosten */}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        <mesh key={`${sx}${sz}`} position={[sx * (w / 2 - 0.06), eave / 2, sz * (d / 2 - 0.06)]} castShadow>
          <boxGeometry args={[0.1, eave, 0.1]} />
          <Std c={dark} r={0.9} />
        </mesh>
      )))}
      {/* Rückwand aus Brettern */}
      {Array.from({ length: boards }, (_, i) => (
        <mesh key={i} position={[-w / 2 + (w / boards) * (i + 0.5), eave / 2, -d / 2 + 0.03]} castShadow receiveShadow>
          <boxGeometry args={[w / boards - 0.012, eave, 0.04]} />
          <Std c={i % 3 === 0 ? dark : wood} r={0.85} />
        </mesh>
      ))}
      {/* Seitenwände halbhoch */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 2 - 0.03), eave * 0.4, -d * 0.1]} castShadow receiveShadow>
          <boxGeometry args={[0.04, eave * 0.8, d * 0.75]} />
          <Std c={wood} r={0.85} />
        </mesh>
      ))}
      {/* Satteldach */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, eave + 0.275, s * (d / 4 + 0.05)]} rotation={[s * pitch, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[w + 0.3, 0.06, slope]} />
          <Std c={roof} r={0.7} />
        </mesh>
      ))}
      <mesh position={[0, eave + 0.56, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, w + 0.34, 12]} />
        <Std c={dark} r={0.8} />
      </mesh>
      {/* Heuraufe an der Rückwand mit Heu */}
      <mesh position={[w * 0.15, 0.9, -d / 2 + 0.25]} castShadow>
        <boxGeometry args={[1.0, 0.5, 0.35]} />
        <Std c={hay} r={1} />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[w * 0.15 - 0.48 + i * 0.12, 0.9, -d / 2 + 0.43]}>
          <boxGeometry args={[0.025, 0.6, 0.025]} />
          <Std c={dark} r={0.8} />
        </mesh>
      ))}
      {/* Stroh am Boden */}
      <mesh position={[0, 0.02, -d * 0.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w - 0.2, d * 0.7]} />
        <Std c={hay} r={1} />
      </mesh>
    </group>
  )
}

/** Heuballen mit Schnüren und abstehenden Halmen */
export function HayBale({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const hay = tint(modern, selected, '#e3bf55', 'light')
  const hay2 = tint(modern, selected, '#cfa640', 'mid')
  const straws = useMemo(() => {
    const rnd = seeded(item.id)
    return Array.from({ length: 24 }, () => ({ x: (rnd() - 0.5) * w, z: (rnd() - 0.5) * d, r: rnd() * 3, l: 0.06 + rnd() * 0.08 }))
  }, [item.id, w, d])
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <Std c={hay} r={1} />
      </mesh>
      {[-0.25, 0.25].map((x) => (
        <mesh key={x} position={[x * w, h / 2, 0]}>
          <boxGeometry args={[0.02, h + 0.006, d + 0.006]} />
          <Std c="#7a5534" r={0.8} />
        </mesh>
      ))}
      {straws.map((s, i) => (
        <mesh key={i} position={[s.x, h + 0.01, s.z]} rotation={[0.9, s.r, 0]}>
          <boxGeometry args={[0.006, s.l, 0.006]} />
          <Std c={hay2} r={1} />
        </mesh>
      ))}
    </group>
  )
}

/** Wassertrog aus Holz mit Wasser */
export function Trough({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const wood = tint(modern, selected, '#94673f', 'dark')
  const t = 0.05
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={`l${s}`} position={[0, h / 2, s * (d / 2 - t / 2)]} castShadow receiveShadow>
          <boxGeometry args={[w, h, t]} />
          <Std c={wood} r={0.85} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`s${s}`} position={[s * (w / 2 - t / 2), h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[t, h, d - 2 * t]} />
          <Std c={wood} r={0.85} />
        </mesh>
      ))}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[w - 2 * t, 0.06, d - 2 * t]} />
        <Std c={wood} r={0.85} />
      </mesh>
      <mesh position={[0, h - 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w - 2 * t, d - 2 * t]} />
        <meshStandardMaterial color="#5bb7d9" roughness={0.08} metalness={0.05} transparent opacity={0.8} />
      </mesh>
    </group>
  )
}
