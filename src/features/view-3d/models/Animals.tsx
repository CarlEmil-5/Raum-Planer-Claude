import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { seeded, shared, tint, type ModelProps } from './common'
import { Std } from './Std'
import { dogState, nowSeconds, TRICK_SECONDS, type DogPose } from '../dogStore'

/**
 * Tiere aus einfachen, runden Körpern (stilisiert, wie Spielfiguren): Hund, Katze, Hase, Igel,
 * Eichhörnchen, Vögel (sitzend und im Schwarm fliegend), Schmetterlinge, Enten und Frosch.
 * Alle bewegen sich ein wenig: atmen, mit dem Schwanz wedeln, umherschauen, flattern.
 */

const sphere = () => shared('sphere', () => new THREE.SphereGeometry(1, 24, 16))
const capsule = () => shared('capsule', () => new THREE.CapsuleGeometry(0.5, 1, 6, 14))
const cone = () => shared('cone', () => new THREE.ConeGeometry(1, 1, 14))

type V3 = [number, number, number]

/** Ellipsoid: Kugel mit Radien sx, sy, sz */
function Blob({ p, s, c, r = 0.85, rot }: { p: V3; s: V3; c: string; r?: number; rot?: V3 }) {
  return (
    <mesh geometry={sphere()} position={p} scale={s} rotation={rot} castShadow receiveShadow>
      <Std c={c} r={r} />
    </mesh>
  )
}

/** Auge mit kleinem Glanzpunkt */
function Eye({ p, r = 0.016, c = '#1b1612' }: { p: V3; r?: number; c?: string }) {
  return (
    <group position={p}>
      <mesh geometry={sphere()} scale={r}>
        <Std c={c} r={0.15} />
      </mesh>
      <mesh geometry={sphere()} position={[r * 0.35, r * 0.4, r * 0.75]} scale={r * 0.3}>
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  )
}

// ---------------- Hund ----------------

/** Gelenkwinkel und Höhen einer Haltung (Winkel in Bogenmaß, 0 = Bein senkrecht, negativ = nach vorn) */
interface DogPoseParams {
  hipY: number
  pitch: number
  frontU: number
  frontK: number
  hindU: number
  hindK: number
  splay: number
  head: number
  tail: number
}

const DOG_POSES: Record<DogPose, DogPoseParams> = {
  // Platz: Bauch am Boden, Vorderpfoten gestreckt, Hinterbeine seitlich angewinkelt
  lie: { hipY: 0.13, pitch: 0, frontU: -1.45, frontK: 0, hindU: -1.25, hindK: 2.45, splay: 0.45, head: 0.1, tail: 1.35 },
  // Sitz: Hinterteil unten, Oberkörper aufgerichtet, Vorderbeine senkrecht
  sit: { hipY: 0.17, pitch: 0.75, frontU: 0, frontK: 0, hindU: -1.4, hindK: 2.6, splay: 0.15, head: 0, tail: 0.9 },
  // Steh: alle vier Beine, Hinterbeine mit leicht gebeugtem Sprunggelenk
  stand: { hipY: 0.4, pitch: 0, frontU: 0, frontK: 0, hindU: -0.25, hindK: 0.5, splay: 0, head: -0.05, tail: 0.6 },
}

const LEG = 0.17

/** Ein Bein mit Ober- und Unterschenkel und Pfote; die Gelenke stellt der Hund pro Bild ein */
function DogLeg({ upper, lower, thick, fur, paw }: { upper: (g: THREE.Group | null) => void; lower: (g: THREE.Group | null) => void; thick: number; fur: string; paw: string }) {
  return (
    <group ref={upper}>
      <mesh geometry={capsule()} position={[0, -LEG / 2, 0]} scale={[thick, LEG + thick * 0.4, thick]} castShadow>
        <Std c={fur} r={0.85} />
      </mesh>
      <group ref={lower} position={[0, -LEG, 0]}>
        <mesh geometry={capsule()} position={[0, -LEG / 2, 0]} scale={[thick * 0.8, LEG + thick * 0.3, thick * 0.8]} castShadow>
          <Std c={fur} r={0.85} />
        </mesh>
        <Blob p={[0, -LEG + 0.005, 0.02]} s={[0.034, 0.026, 0.048]} c={paw} />
      </group>
    </group>
  )
}

/** Herz aus zwei Kugeln und einem Kegel */
function Heart({ g }: { g: (x: THREE.Group | null) => void }) {
  return (
    <group ref={g} scale={0}>
      <mesh geometry={sphere()} position={[-0.022, 0.012, 0]} scale={0.028}>
        <meshStandardMaterial color="#ff4f7b" emissive="#ff4f7b" emissiveIntensity={0.5} roughness={0.4} />
      </mesh>
      <mesh geometry={sphere()} position={[0.022, 0.012, 0]} scale={0.028}>
        <meshStandardMaterial color="#ff4f7b" emissive="#ff4f7b" emissiveIntensity={0.5} roughness={0.4} />
      </mesh>
      <mesh geometry={cone()} position={[0, -0.025, 0]} rotation={[0, 0, Math.PI]} scale={[0.045, 0.05, 0.03]}>
        <meshStandardMaterial color="#ff4f7b" emissive="#ff4f7b" emissiveIntensity={0.5} roughness={0.4} />
      </mesh>
    </group>
  )
}

/**
 * Hund mit Gelenken: liegt, sitzt oder steht, dreht sich, gibt Pfote und genießt Streicheln
 * (Hand streicht über den Kopf, Augen zu, Schwanz wedelt wild, Herzen steigen auf).
 * Befehle kommen aus dem Hundemenü (dogStore); ohne Befehl liegt er im Körbchen.
 */
export function Dog({ item, modern, selected }: ModelProps) {
  const base = Math.max(0, item.size.h - 0.42)
  const k = item.size.d / 0.85
  const tan = tint(modern, selected, '#c98a4b', 'mid')
  const white = tint(modern, selected, '#f6efe4', 'light')
  const brown = tint(modern, selected, '#6b4329', 'dark')
  const spin = useRef<THREE.Group>(null)
  const hip = useRef<THREE.Group>(null)
  const chest = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const jaw = useRef<THREE.Mesh>(null)
  const tongue = useRef<THREE.Group>(null)
  const hand = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group[]>([])
  const ears = useRef<THREE.Group[]>([])
  const hearts = useRef<THREE.Group[]>([])
  // Beine: 0/1 vorn links/rechts, 2/3 hinten links/rechts; je Ober- und Unterschenkel
  const uppers = useRef<THREE.Group[]>([])
  const lowers = useRef<THREE.Group[]>([])
  const cur = useRef<DogPoseParams>({ ...DOG_POSES.lie })
  useFrame((st, dt) => {
    const t = st.clock.elapsedTime
    const s = dogState(item.id)
    const age = nowSeconds() - s.at
    const target = DOG_POSES[s.pose]
    const c = cur.current
    // Weich in die neue Haltung gleiten
    const rate = 1 - Math.exp(-Math.min(dt, 0.1) * 6)
    for (const key of Object.keys(target) as (keyof DogPoseParams)[]) c[key] += (target[key] - c[key]) * rate
    const petting = s.trick === 'pet'
    const happy = petting ? 1 : 0
    // Drehung: einmal im Kreis mit kleinem Hopser
    if (spin.current) {
      if (s.trick === 'spin') {
        const p = Math.min(1, Math.max(0, (age - 0.35) / 1.5))
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
        spin.current.rotation.y = e * Math.PI * 2
        spin.current.position.y = Math.sin(p * Math.PI) * 0.08
      } else {
        spin.current.rotation.y = 0
        spin.current.position.y = 0
      }
    }
    if (hip.current) {
      hip.current.position.y = c.hipY
      hip.current.rotation.x = -c.pitch
    }
    // Atmen
    if (chest.current) chest.current.scale.y = 1 + Math.sin(t * (petting ? 2.6 : 1.6)) * 0.03
    // Beine: Weltwinkel minus Neigung des Rumpfes
    const walkStep = s.trick === 'spin' ? Math.sin(t * 14) * 0.35 : 0
    for (let i = 0; i < 4; i++) {
      const front = i < 2
      const side = i % 2 ? 1 : -1
      let U = (front ? c.frontU : c.hindU) + c.pitch
      let K = front ? c.frontK : c.hindK
      // Beim Drehen trippeln die Beine
      U += walkStep * (i === 0 || i === 3 ? 1 : -1)
      // Pfote geben: rechte Vorderpfote hebt sich und wippt
      if (front && side === 1 && s.trick === 'paw' && age > 0.4) {
        const lift = Math.min(1, (age - 0.4) / 0.4) * Math.min(1, Math.max(0, (TRICK_SECONDS.paw - age) / 0.4))
        U += lift * (-1.5 + Math.sin(t * 5) * 0.1)
        K += lift * 0.45
      }
      const up = uppers.current[i]
      const low = lowers.current[i]
      if (up) {
        up.rotation.x = U
        up.rotation.z = front ? 0 : -side * c.splay
      }
      if (low) low.rotation.x = K
    }
    if (head.current) {
      // Kopf bleibt waagrecht, schaut umher; beim Streicheln schmiegt er sich in die Hand
      const look = petting ? Math.sin(t * 1.4) * 0.12 : Math.sin(t * 0.35) * 0.35
      head.current.rotation.x = c.pitch * 0.85 + c.head + (petting ? -0.2 + Math.sin(t * 2.4) * 0.06 : 0)
      head.current.rotation.y = s.trick === 'paw' ? 0 : look
      head.current.rotation.z = petting ? 0.25 + Math.sin(t * 1.2) * 0.08 : Math.sin(t * 0.5) * 0.08
    }
    // Hecheln mit Zunge, wenn er sich freut, steht oder Kunststücke macht
    const pant = s.pose !== 'lie' || s.trick ? 1 : 0
    if (jaw.current) jaw.current.rotation.x = pant * (0.25 + Math.sin(t * 9) * 0.08)
    if (tongue.current) tongue.current.scale.setScalar(pant ? 1 : 0.001)
    // Augen schließen beim Streicheln, sonst gelegentlich blinzeln
    const blink = Math.max(0, Math.sin(t * 0.7 + 1) - 0.985) > 0 ? 0.15 : 1
    eyes.current.forEach((e) => e && (e.scale.y = petting ? 0.15 : blink))
    if (tail.current) {
      tail.current.rotation.x = -c.tail
      tail.current.rotation.y = Math.sin(t * (7 + happy * 9)) * (0.55 + happy * 0.25)
    }
    const twitch = Math.max(0, Math.sin(t * 0.9) - 0.92) * 6
    ears.current.forEach((e, i) => e && (e.rotation.x = (i ? twitch * 0.4 : 0) + (petting ? -0.35 : 0)))
    // Hand streicht über Kopf und Nacken
    if (hand.current) {
      const show = petting ? Math.min(1, age / 0.35) * Math.min(1, Math.max(0, (TRICK_SECONDS.pet - age) / 0.4)) : 0
      hand.current.scale.setScalar(show)
      hand.current.position.z = 0.04 - (Math.sin(t * 3.2) * 0.5 + 0.5) * 0.14
      hand.current.position.y = 0.17 - (Math.sin(t * 3.2) * 0.5 + 0.5) * 0.02
    }
    // Herzen steigen nacheinander auf
    hearts.current.forEach((h, i) => {
      if (!h) return
      if (!petting) return void h.scale.setScalar(0)
      const p = ((age + i * 0.8) % 2.4) / 2.4
      h.position.set(Math.sin(p * 6 + i) * 0.08 + (i - 1) * 0.06, 0.25 + p * 0.45, 0)
      h.scale.setScalar(Math.sin(p * Math.PI) * 1.2)
      h.rotation.y = Math.sin(t * 2 + i) * 0.5
    })
  })
  return (
    <group position={[0, base, 0]} scale={[k, k, k]}>
      <group ref={spin}>
        {/* Rumpf hängt an der Hüfte und neigt sich beim Sitzen nach hinten */}
        <group ref={hip} position={[0, 0.13, -0.2]}>
          <group ref={chest}>
            <mesh geometry={capsule()} position={[0, 0.02, 0.19]} rotation={[Math.PI / 2, 0, 0]} scale={[0.24, 0.3, 0.23]} castShadow receiveShadow>
              <Std c={tan} r={0.85} />
            </mesh>
            {/* Sattel (dunkler Rücken), helle Brust und Bauch */}
            <Blob p={[0, 0.1, 0.14]} s={[0.1, 0.05, 0.2]} c={brown} />
            <Blob p={[0, 0.02, 0.38]} s={[0.1, 0.11, 0.08]} c={white} />
            <Blob p={[0, -0.06, 0.2]} s={[0.08, 0.05, 0.16]} c={white} />
            {/* Kräftige Oberschenkel hinten */}
            {[-1, 1].map((s) => (
              <Blob key={s} p={[s * 0.09, 0.0, 0.03]} s={[0.055, 0.1, 0.1]} c={tan} />
            ))}
          </group>
          {/* Beine: Schultern vorn, Hüftgelenke hinten */}
          {[0, 1, 2, 3].map((i) => {
            const front = i < 2
            const side = i % 2 ? 1 : -1
            return (
              <group key={i} position={[side * (front ? 0.075 : 0.09), front ? -0.03 : -0.03, front ? 0.36 : 0.03]}>
                <DogLeg
                  upper={(g) => void (g && (uppers.current[i] = g))}
                  lower={(g) => void (g && (lowers.current[i] = g))}
                  thick={front ? 0.06 : 0.065}
                  fur={tan}
                  paw={white}
                />
              </group>
            )
          })}
          {/* Halsband mit Marke */}
          <mesh position={[0, 0.11, 0.42]} rotation={[Math.PI / 2 - 0.6, 0, 0]} castShadow>
            <torusGeometry args={[0.075, 0.014, 10, 28]} />
            <Std c={tint(modern, selected, '#e2453c', 'dark')} r={0.5} />
          </mesh>
          <mesh position={[0, 0.05, 0.47]}>
            <cylinderGeometry args={[0.018, 0.018, 0.005, 16]} />
            <Std c="#f2c14e" r={0.3} m={0.8} />
          </mesh>
          {/* Hals und Kopf */}
          <Blob p={[0, 0.12, 0.42]} s={[0.075, 0.1, 0.08]} c={tan} />
          <group ref={head} position={[0, 0.2, 0.46]}>
            <Blob p={[0, 0.04, 0]} s={[0.1, 0.095, 0.1]} c={tan} />
            <Blob p={[0, 0.0, 0.09]} s={[0.065, 0.055, 0.08]} c={white} />
            <Blob p={[0, 0.07, 0.07]} s={[0.025, 0.06, 0.05]} c={white} />
            <mesh geometry={sphere()} position={[0, 0.02, 0.165]} scale={[0.024, 0.018, 0.016]}>
              <Std c="#1d1a18" r={0.25} />
            </mesh>
            {/* Unterkiefer öffnet sich beim Hecheln, Zunge hängt heraus */}
            <mesh ref={jaw} geometry={sphere()} position={[0, -0.035, 0.08]} scale={[0.05, 0.022, 0.065]}>
              <Std c={white} r={0.85} />
            </mesh>
            <group ref={tongue}>
              <mesh geometry={sphere()} position={[0, -0.05, 0.13]} rotation={[0.5, 0, 0]} scale={[0.026, 0.008, 0.04]}>
                <Std c="#e86a7a" r={0.5} />
              </mesh>
            </group>
            {[-1, 1].map((s, i) => (
              <group key={s} ref={(g) => void (g && (eyes.current[i] = g))} position={[s * 0.045, 0.07, 0.085]}>
                <Eye p={[0, 0, 0]} />
              </group>
            ))}
            {/* Schlappohren */}
            {[-1, 1].map((s, i) => (
              <group key={s} ref={(g) => void (g && (ears.current[i] = g))} position={[s * 0.09, 0.08, -0.01]}>
                <Blob p={[s * 0.02, -0.07, 0]} s={[0.025, 0.09, 0.055]} c={brown} rot={[0, 0, s * 0.25]} />
              </group>
            ))}
            {/* Streichelnde Hand */}
            <group ref={hand} scale={0}>
              <mesh geometry={sphere()} scale={[0.055, 0.02, 0.06]} castShadow>
                <Std c="#f1c7a4" r={0.7} />
              </mesh>
              {[-1.5, -0.5, 0.5, 1.5].map((o) => (
                <mesh key={o} geometry={capsule()} position={[o * 0.024, -0.008, 0.075 - Math.abs(o) * 0.008]} rotation={[Math.PI / 2 + 0.25, 0, 0]} scale={[0.018, 0.05, 0.018]} castShadow>
                  <Std c="#f1c7a4" r={0.7} />
                </mesh>
              ))}
              <mesh geometry={capsule()} position={[0.06, -0.004, 0.02]} rotation={[Math.PI / 2, 0, -0.8]} scale={[0.02, 0.045, 0.02]}>
                <Std c="#f1c7a4" r={0.7} />
              </mesh>
            </group>
          </group>
          {/* Schwanz mit weißer Spitze */}
          <group ref={tail} position={[0, 0.07, -0.08]}>
            <mesh geometry={capsule()} position={[0, 0.08, 0]} scale={[0.04, 0.17, 0.04]} castShadow>
              <Std c={tan} r={0.85} />
            </mesh>
            <Blob p={[0, 0.17, 0]} s={[0.026, 0.035, 0.026]} c={white} />
          </group>
        </group>
        {/* Herzen über dem Kopf */}
        <group position={[0, 0.45, 0.25]}>
          {[0, 1, 2].map((i) => (
            <Heart key={i} g={(g) => void (g && (hearts.current[i] = g))} />
          ))}
        </group>
      </group>
    </group>
  )
}

/** Hundebett: runder Wulst, weiches Kissen mit Pfotenabdrücken und ein Kauknochen */
export function DogBed({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const coral = tint(modern, selected, '#ff8a6b', 'mid')
  const cream = tint(modern, selected, '#fff4df', 'light')
  const paw = tint(modern, selected, '#f2b7a0', 'mid')
  const tube = Math.min(h * 0.45, 0.1)
  const R = Math.min(w, d) / 2 - tube
  return (
    <group scale={[w / Math.min(w, d), 1, d / Math.min(w, d)]}>
      <mesh position={[0, 0.035, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R + tube * 0.6, R + tube * 0.7, 0.07, 40]} />
        <Std c={coral} r={0.9} />
      </mesh>
      <mesh position={[0, h - tube, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <torusGeometry args={[R, tube, 16, 48]} />
        <Std c={coral} r={0.95} />
      </mesh>
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <cylinderGeometry args={[R - 0.01, R - 0.01, 0.06, 40]} />
        <Std c={cream} r={1} />
      </mesh>
      {/* Pfotenabdrücke auf dem Kissenrand */}
      {[0.9, 2.4, 4.0, 5.4].map((a, i) => (
        <group key={i} position={[Math.cos(a) * R * 0.78, 0.131, Math.sin(a) * R * 0.78]} rotation={[-Math.PI / 2, 0, a]}>
          <mesh scale={[0.028, 0.022, 1]}>
            <circleGeometry args={[1, 16]} />
            <Std c={paw} r={1} />
          </mesh>
          {[-1, -0.35, 0.35, 1].map((o) => (
            <mesh key={o} position={[o * 0.022, 0.03 - Math.abs(o) * 0.008, 0.0005]} scale={0.009}>
              <circleGeometry args={[1, 12]} />
              <Std c={paw} r={1} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Kauknochen */}
      <group position={[R * 0.55, 0.15, -R * 0.45]} rotation={[0, 0.6, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.014, 0.014, 0.12, 10]} />
          <Std c="#fbf6ea" r={0.6} />
        </mesh>
        {[-1, 1].flatMap((s) => [-1, 1].map((u) => <Blob key={`${s}${u}`} p={[s * 0.065, 0, u * 0.014]} s={[0.02, 0.02, 0.02]} c="#fbf6ea" />))}
      </group>
    </group>
  )
}

// ---------------- Katze ----------------

/** Sitzende Katze (rot getigert), Schwanzspitze und Ohren bewegen sich, blinzelt */
export function Cat({ item, modern, selected }: ModelProps) {
  const k = item.size.h / 0.38
  const orange = tint(modern, selected, '#ec9a4c', 'mid')
  const light = tint(modern, selected, '#fbe3c6', 'light')
  const stripe = tint(modern, selected, '#c96d2b', 'dark')
  const tail = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  useFrame((st) => {
    const t = st.clock.elapsedTime
    if (tail.current) tail.current.rotation.y = Math.sin(t * 1.4) * 0.3
    if (eyes.current) eyes.current.scale.y = Math.sin(t * 0.7) > 0.97 ? 0.15 : 1
    if (head.current) head.current.rotation.y = Math.sin(t * 0.4 + 1) * 0.45
  })
  return (
    <group scale={k}>
      <Blob p={[0, 0.11, -0.03]} s={[0.1, 0.12, 0.12]} c={orange} />
      <Blob p={[0, 0.13, 0.04]} s={[0.07, 0.1, 0.06]} c={light} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Blob p={[s * 0.07, 0.05, -0.05]} s={[0.04, 0.05, 0.08]} c={orange} />
          <mesh geometry={capsule()} position={[s * 0.035, 0.06, 0.07]} scale={[0.035, 0.09, 0.035]} castShadow>
            <Std c={light} r={0.85} />
          </mesh>
          {/* Streifen */}
          <Blob p={[s * 0.085, 0.16, -0.05]} s={[0.025, 0.012, 0.05]} c={stripe} rot={[0, 0, s * 0.6]} />
        </group>
      ))}
      <group ref={head} position={[0, 0.27, 0.02]}>
        <Blob p={[0, 0, 0]} s={[0.075, 0.068, 0.07]} c={orange} />
        <Blob p={[0, -0.02, 0.05]} s={[0.04, 0.03, 0.03]} c={light} />
        <mesh geometry={sphere()} position={[0, -0.005, 0.072]} scale={[0.01, 0.007, 0.006]}>
          <Std c="#e07a86" r={0.5} />
        </mesh>
        <group ref={eyes}>
          <Eye p={[-0.03, 0.015, 0.058]} r={0.012} c="#5f9a3c" />
          <Eye p={[0.03, 0.015, 0.058]} r={0.012} c="#5f9a3c" />
        </group>
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={cone()} position={[s * 0.045, 0.07, 0]} rotation={[0, 0, -s * 0.25]} scale={[0.028, 0.05, 0.018]} castShadow>
            <Std c={orange} r={0.85} />
          </mesh>
        ))}
        <Blob p={[0, 0.055, -0.01]} s={[0.012, 0.008, 0.03]} c={stripe} />
      </group>
      {/* Schwanz liegt um die Pfoten */}
      <group ref={tail} position={[0.03, 0.02, -0.12]}>
        {Array.from({ length: 7 }, (_, i) => {
          const a = (i / 6) * Math.PI * 0.9
          return <Blob key={i} p={[Math.sin(a) * 0.12, 0.012, -Math.cos(a) * 0.06 + 0.06]} s={[0.025, 0.022, 0.03]} c={i > 4 ? stripe : orange} />
        })}
      </group>
    </group>
  )
}

// ---------------- Hase ----------------

/** Hase: hoppelt ab und zu ein kleines Stück auf der Stelle, Nase und Ohren zucken */
export function Rabbit({ item, modern, selected }: ModelProps) {
  const k = item.size.d / 0.38
  const rnd = useMemo(() => seeded(item.id), [item.id])
  const phase = useMemo(() => rnd() * 10, [rnd])
  const fur = tint(modern, selected, phase > 5 ? '#c8ad8f' : '#e9e3da', 'mid')
  const light = tint(modern, selected, '#fbf8f3', 'light')
  const g = useRef<THREE.Group>(null)
  const ears = useRef<THREE.Group>(null)
  useFrame((st) => {
    const t = st.clock.elapsedTime + phase
    const cyc = t % 4
    if (g.current) {
      g.current.position.y = cyc < 0.5 ? Math.sin((cyc / 0.5) * Math.PI) * 0.08 : 0
      g.current.rotation.y = Math.floor(t / 4) * 0.9
    }
    if (ears.current) ears.current.rotation.x = Math.sin(t * 3) * 0.08 - 0.15
  })
  return (
    <group ref={g} scale={k}>
      <Blob p={[0, 0.1, -0.04]} s={[0.085, 0.09, 0.12]} c={fur} />
      <Blob p={[0, 0.06, 0.06]} s={[0.05, 0.06, 0.05]} c={light} />
      <Blob p={[0, 0.11, -0.16]} s={[0.035, 0.035, 0.035]} c={light} />
      {[-1, 1].map((s) => (
        <Blob key={s} p={[s * 0.06, 0.04, -0.06]} s={[0.035, 0.04, 0.08]} c={fur} />
      ))}
      <group position={[0, 0.17, 0.07]}>
        <Blob p={[0, 0, 0]} s={[0.06, 0.058, 0.065]} c={fur} />
        <mesh geometry={sphere()} position={[0, -0.005, 0.064]} scale={0.009}>
          <Std c="#e58a95" r={0.5} />
        </mesh>
        <Eye p={[-0.035, 0.015, 0.042]} r={0.011} />
        <Eye p={[0.035, 0.015, 0.042]} r={0.011} />
        <group ref={ears} position={[0, 0.04, -0.02]}>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.025, 0, 0]} rotation={[0, 0, -s * 0.18]}>
              <mesh geometry={capsule()} position={[0, 0.07, 0]} scale={[0.028, 0.1, 0.014]} castShadow>
                <Std c={fur} r={0.85} />
              </mesh>
              <mesh geometry={capsule()} position={[0, 0.07, 0.007]} scale={[0.015, 0.08, 0.006]}>
                <Std c="#f0b8bd" r={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  )
}

// ---------------- Igel ----------------

export function Hedgehog({ item, modern, selected }: ModelProps) {
  const k = item.size.d / 0.3
  const spikes = useMemo(() => {
    const out: { p: V3; q: THREE.Quaternion }[] = []
    const rnd = seeded(item.id)
    for (let i = 0; i < 90; i++) {
      // Stacheln auf der oberen, hinteren Körperhälfte
      const u = rnd() * Math.PI * 2
      const v = rnd() * Math.PI * 0.5
      const n = new THREE.Vector3(Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v))
      if (n.z > 0.55) continue
      const p: V3 = [n.x * 0.09, 0.05 + n.y * 0.075, n.z * 0.12 - 0.01]
      out.push({ p, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.clone().add(new THREE.Vector3(0, 0, -0.5)).normalize()) })
    }
    return out
  }, [item.id])
  const spikeC = tint(modern, selected, '#6d5039', 'dark')
  const face = tint(modern, selected, '#d9b48f', 'light')
  const g = useRef<THREE.Group>(null)
  useFrame((st) => {
    if (g.current) g.current.rotation.x = Math.sin(st.clock.elapsedTime * 2.5) * 0.06
  })
  return (
    <group scale={k}>
      <Blob p={[0, 0.05, -0.01]} s={[0.09, 0.07, 0.12]} c={tint(modern, selected, '#8a6a4e', 'dark')} />
      {spikes.map((s, i) => (
        <mesh key={i} geometry={cone()} position={s.p} quaternion={s.q} scale={[0.012, 0.05, 0.012]}>
          <Std c={spikeC} r={0.9} />
        </mesh>
      ))}
      <group ref={g} position={[0, 0.045, 0.1]}>
        <mesh geometry={cone()} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.03]} scale={[0.04, 0.08, 0.035]} castShadow>
          <Std c={face} r={0.85} />
        </mesh>
        <mesh geometry={sphere()} position={[0, 0, 0.072]} scale={0.011}>
          <Std c="#1a1614" r={0.3} />
        </mesh>
        <Eye p={[-0.022, 0.018, 0.035]} r={0.007} />
        <Eye p={[0.022, 0.018, 0.035]} r={0.007} />
      </group>
    </group>
  )
}

// ---------------- Eichhörnchen ----------------

export function Squirrel({ item, modern, selected }: ModelProps) {
  const k = item.size.d / 0.36
  const red = tint(modern, selected, '#c4612b', 'mid')
  const light = tint(modern, selected, '#f6e2c8', 'light')
  const tail = useRef<THREE.Group>(null)
  useFrame((st) => {
    if (tail.current) tail.current.rotation.x = Math.sin(st.clock.elapsedTime * 2.2) * 0.12
  })
  return (
    <group scale={k}>
      <Blob p={[0, 0.08, 0]} s={[0.05, 0.075, 0.06]} c={red} />
      <Blob p={[0, 0.08, 0.035]} s={[0.032, 0.055, 0.03]} c={light} />
      <group position={[0, 0.17, 0.03]}>
        <Blob p={[0, 0, 0]} s={[0.04, 0.038, 0.045]} c={red} />
        <Eye p={[-0.022, 0.01, 0.03]} r={0.008} />
        <Eye p={[0.022, 0.01, 0.03]} r={0.008} />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={cone()} position={[s * 0.022, 0.045, -0.005]} scale={[0.012, 0.03, 0.01]}>
            <Std c={red} r={0.85} />
          </mesh>
        ))}
      </group>
      {/* Nuss in den Pfoten */}
      <Blob p={[0, 0.11, 0.065]} s={[0.018, 0.022, 0.018]} c={tint(modern, selected, '#8a5a2b', 'dark')} />
      {/* Buschiger Schwanz, nach oben gebogen */}
      <group ref={tail} position={[0, 0.04, -0.06]}>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 5) * Math.PI * 0.85
          return <Blob key={i} p={[0, Math.sin(a) * 0.16, -Math.cos(a) * 0.04 - 0.05 + i * 0.012]} s={[0.04 + i * 0.004, 0.05, 0.045]} c={red} />
        })}
      </group>
    </group>
  )
}

// ---------------- Vögel ----------------

const BIRD_LOOKS = [
  { body: '#8a6a4f', breast: '#ef7d3c', head: '#8a6a4f' }, // Rotkehlchen
  { body: '#5c8fd6', breast: '#f6d44a', head: '#2c4f8f' }, // Blaumeise
  { body: '#4a4a52', breast: '#e86a6a', head: '#24242a' }, // Gimpel
  { body: '#9a7b55', breast: '#e9dcc4', head: '#7a5d3e' }, // Spatz
]

/** Kleiner Vogel; sitzt auf Höhe size.h (z. B. auf der Brüstung), schaut umher und pickt */
export function PerchedBird({ x = 0, y, z = 0, look, modern, selected, phase = 0, scale = 1 }: { x?: number; y: number; z?: number; look: number; modern: boolean; selected: boolean; phase?: number; scale?: number }) {
  const L = BIRD_LOOKS[look % BIRD_LOOKS.length]
  const head = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  useFrame((st) => {
    const t = st.clock.elapsedTime + phase
    if (head.current) head.current.rotation.y = Math.round(Math.sin(t * 0.8) * 2) * 0.35
    if (body.current) body.current.rotation.x = Math.max(0, Math.sin(t * 1.7) - 0.85) * 3
  })
  return (
    <group position={[x, y, z]} scale={scale}>
      <group ref={body}>
        <Blob p={[0, 0.045, -0.01]} s={[0.035, 0.035, 0.05]} c={tint(modern, selected, L.body, 'mid')} />
        <Blob p={[0, 0.04, 0.018]} s={[0.026, 0.03, 0.026]} c={tint(modern, selected, L.breast, 'light')} />
        <mesh geometry={capsule()} position={[0, 0.05, -0.06]} rotation={[-1.1, 0, 0]} scale={[0.02, 0.04, 0.008]}>
          <Std c={tint(modern, selected, L.body, 'mid')} r={0.85} />
        </mesh>
        <group ref={head} position={[0, 0.085, 0.015]}>
          <Blob p={[0, 0, 0]} s={[0.024, 0.023, 0.025]} c={tint(modern, selected, L.head, 'mid')} />
          <mesh geometry={cone()} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.003, 0.03]} scale={[0.006, 0.016, 0.006]}>
            <Std c="#f0b13a" r={0.5} />
          </mesh>
          <Eye p={[-0.014, 0.006, 0.016]} r={0.005} />
          <Eye p={[0.014, 0.006, 0.016]} r={0.005} />
        </group>
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.012, 0.007, 0]}>
          <cylinderGeometry args={[0.002, 0.002, 0.016, 5]} />
          <Std c="#d98a3a" r={0.6} />
        </mesh>
      ))}
    </group>
  )
}

export function Bird({ item, modern, selected }: ModelProps) {
  const look = useMemo(() => Math.floor(seeded(item.id)() * 4), [item.id])
  return <PerchedBird y={Math.max(0, item.size.h - 0.12)} look={look} modern={modern} selected={selected} phase={look * 1.7} scale={item.size.d / 0.2 * 1.6} />
}

/** Fliegender Vogel mit schlagenden Flügeln (Schwalbe) */
function FlyingBird({ modern, selected }: { modern: boolean; selected: boolean }) {
  return (
    <group>
      <mesh geometry={capsule()} rotation={[Math.PI / 2, 0, 0]} scale={[0.05, 0.12, 0.05]} castShadow>
        <Std c={tint(modern, selected, '#2d3550', 'dark')} r={0.6} />
      </mesh>
      <Blob p={[0, -0.012, 0.03]} s={[0.035, 0.03, 0.06]} c={tint(modern, selected, '#f3efe8', 'light')} />
      <mesh geometry={cone()} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.12]} scale={[0.01, 0.03, 0.01]}>
        <Std c="#3a3a3a" r={0.6} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} name={s < 0 ? 'wl' : 'wr'}>
          <mesh position={[s * 0.12, 0, 0]} scale={[0.24, 0.006, 0.08]} castShadow>
            <boxGeometry args={[1, 1, 1]} />
            <Std c={tint(modern, selected, '#2d3550', 'dark')} r={0.6} />
          </mesh>
        </group>
      ))}
      {/* Gegabelter Schwanz */}
      {[-1, 1].map((s) => (
        <mesh key={`t${s}`} position={[s * 0.025, 0, -0.14]} rotation={[0, s * 0.35, 0]} scale={[0.012, 0.004, 0.09]}>
          <boxGeometry args={[1, 1, 1]} />
          <Std c={tint(modern, selected, '#2d3550', 'dark')} r={0.6} />
        </mesh>
      ))}
    </group>
  )
}

/** Vogelschwarm: kreist in wechselnder Höhe über dem Platz, die Flügel schlagen */
export function BirdFlock({ item, modern, selected }: ModelProps) {
  const birds = useMemo(() => {
    const rnd = seeded(item.id)
    return Array.from({ length: 7 }, () => ({ r: item.size.w / 2 * (0.6 + rnd() * 0.4), phase: rnd() * Math.PI * 2, speed: 0.22 + rnd() * 0.1, y: item.size.h - 1.5 + rnd() * 2, flap: 9 + rnd() * 4 }))
  }, [item.id, item.size.w, item.size.h])
  const refs = useRef<THREE.Group[]>([])
  useFrame((st) => {
    const t = st.clock.elapsedTime
    birds.forEach((b, i) => {
      const g = refs.current[i]
      if (!g) return
      const a = b.phase + t * b.speed
      g.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.7 + b.phase) * 0.6, Math.sin(a) * b.r)
      // Flugrichtung: tangential zum Kreis
      g.rotation.set(0, -a, Math.sin(t * 0.7 + b.phase) * 0.15 - 0.25)
      const flap = Math.sin(t * b.flap) * 0.7
      const wl = g.getObjectByName('wl')
      const wr = g.getObjectByName('wr')
      if (wl) wl.rotation.z = -flap
      if (wr) wr.rotation.z = flap
    })
  })
  return (
    <group>
      {birds.map((_, i) => (
        <group key={i} ref={(g) => void (g && (refs.current[i] = g))} scale={1.3}>
          <FlyingBird modern={modern} selected={selected} />
        </group>
      ))}
    </group>
  )
}

const BUTTERFLY = ['#ffd23f', '#5ab0ff', '#ff8c42', '#ff7ab8', '#ffffff', '#b28dff']

/** Schmetterlinge: flattern in Schleifen über den Blumen */
export function Butterflies({ item, modern, selected }: ModelProps) {
  const list = useMemo(() => {
    const rnd = seeded(item.id)
    return Array.from({ length: 5 }, (_, i) => ({ c: BUTTERFLY[(i + Math.floor(rnd() * 6)) % 6], p: rnd() * 10, sx: 0.4 + rnd() * 0.6, sz: 0.4 + rnd() * 0.6, f: 0.25 + rnd() * 0.25 }))
  }, [item.id])
  const refs = useRef<THREE.Group[]>([])
  const wing = shared('wing', () => {
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.bezierCurveTo(0.03, 0.05, 0.08, 0.06, 0.07, 0.01)
    s.bezierCurveTo(0.08, -0.03, 0.04, -0.05, 0, 0)
    return new THREE.ShapeGeometry(s, 12)
  })
  const { w, d, h } = item.size
  useFrame((st) => {
    const t = st.clock.elapsedTime
    list.forEach((b, i) => {
      const g = refs.current[i]
      if (!g) return
      const tt = t * b.f + b.p
      const x = Math.sin(tt * 1.3) * (w / 2) * b.sx
      const z = Math.sin(tt * 0.9 + 1.2) * (d / 2) * b.sz
      g.position.set(x, 0.3 + (Math.sin(tt * 2.3) * 0.5 + 0.5) * (h - 0.3), z)
      g.rotation.y = Math.atan2(Math.cos(tt * 1.3) * 1.3 * b.sx, Math.cos(tt * 0.9 + 1.2) * 0.9 * b.sz)
      const flap = Math.sin(t * 18 + b.p) * 0.9
      const l = g.children[0]
      const r = g.children[1]
      if (l) l.rotation.z = flap
      if (r) r.rotation.z = -flap
    })
  })
  return (
    <group>
      {list.map((b, i) => (
        <group key={i} ref={(g) => void (g && (refs.current[i] = g))}>
          {[1, -1].map((s) => (
            <group key={s}>
              <mesh geometry={wing} rotation={[-Math.PI / 2, 0, 0]} scale={[s * 1.1, 1, 1]}>
                <Std c={tint(modern, selected, b.c, 'light')} r={0.7} side={THREE.DoubleSide} />
              </mesh>
            </group>
          ))}
          <mesh geometry={capsule()} rotation={[Math.PI / 2, 0, 0]} scale={[0.008, 0.04, 0.008]}>
            <Std c="#2b2522" r={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ---------------- Teichbewohner ----------------

/** Ente, schwimmt auf einer Ellipse um die Teichmitte und wippt auf dem Wasser */
export function Duck({ rx, rz, y, phase, speed, male, modern, selected }: { rx: number; rz: number; y: number; phase: number; speed: number; male: boolean; modern: boolean; selected: boolean }) {
  const g = useRef<THREE.Group>(null)
  useFrame((st) => {
    const t = st.clock.elapsedTime
    const a = phase + t * speed
    if (!g.current) return
    g.current.position.set(Math.cos(a) * rx, y + Math.sin(t * 2 + phase) * 0.006, Math.sin(a) * rz)
    // Blick in Schwimmrichtung
    g.current.rotation.y = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz)
  })
  const body = male ? '#cfc6b8' : '#a4835f'
  const head = male ? '#2f7d4f' : '#8a6a4a'
  return (
    <group ref={g}>
      <Blob p={[0, 0.03, 0]} s={[0.07, 0.05, 0.11]} c={tint(modern, selected, body, 'light')} />
      <Blob p={[0, 0.05, -0.08]} s={[0.04, 0.03, 0.05]} c={tint(modern, selected, male ? '#3b3b40' : body, 'mid')} rot={[0.5, 0, 0]} />
      {male && <Blob p={[0, 0.06, 0.07]} s={[0.05, 0.04, 0.04]} c={tint(modern, selected, '#8a4b33', 'mid')} />}
      <group position={[0, 0.12, 0.08]}>
        <Blob p={[0, 0, 0]} s={[0.035, 0.035, 0.04]} c={tint(modern, selected, head, 'mid')} />
        {male && (
          <mesh position={[0, -0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.025, 0.005, 8, 20]} />
            <Std c="#ffffff" r={0.6} />
          </mesh>
        )}
        <Blob p={[0, -0.008, 0.045]} s={[0.016, 0.007, 0.025]} c="#f2b233" />
        <Eye p={[-0.022, 0.01, 0.02]} r={0.006} />
        <Eye p={[0.022, 0.01, 0.02]} r={0.006} />
      </group>
    </group>
  )
}

export function Frog({ position, modern, selected }: { position: V3; modern: boolean; selected: boolean }) {
  const g = useRef<THREE.Group>(null)
  useFrame((st) => {
    if (g.current) g.current.scale.y = 1 + Math.max(0, Math.sin(st.clock.elapsedTime * 3)) * 0.06
  })
  const green = tint(modern, selected, '#6cbf4a', 'mid')
  return (
    <group position={position} ref={g}>
      <Blob p={[0, 0.025, 0]} s={[0.04, 0.025, 0.045]} c={green} />
      <Blob p={[0, 0.02, 0.02]} s={[0.03, 0.015, 0.025]} c={tint(modern, selected, '#d9ef9a', 'light')} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Blob p={[s * 0.018, 0.05, 0.02]} s={[0.014, 0.014, 0.014]} c={green} />
          <Eye p={[s * 0.018, 0.056, 0.03]} r={0.007} />
          <Blob p={[s * 0.04, 0.01, -0.02]} s={[0.018, 0.01, 0.03]} c={green} />
        </group>
      ))}
    </group>
  )
}
