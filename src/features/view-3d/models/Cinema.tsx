import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { deviceState } from '../../../app/devices'
import { seeded, shared, tint, type ModelProps } from './common'
import { Std } from './Std'

/**
 * Heimkino: Beamer an der Decke (bei laufender Leinwand leuchtet die Linse und ein Lichtkegel
 * reicht zur Leinwand) und eine Popcornmaschine, in der Popcorn hüpft.
 */

export function Projector({ item, modern, selected, floor }: ModelProps) {
  const { w, d, h } = item.size
  // Nächste Leinwand der Etage; der Lichtkegel zeigt dorthin
  const screen = useMemo(() => {
    const screens = floor.furniture.filter((f) => f.shape === 'cinema-screen')
    const near = screens.sort((a, b) => Math.hypot(a.position.x - item.position.x, a.position.y - item.position.y) - Math.hypot(b.position.x - item.position.x, b.position.y - item.position.y))[0]
    if (!near) return null
    const a = (item.rotation * Math.PI) / 180
    const dx = near.position.x - item.position.x
    const dy = near.position.y - item.position.y
    // In das lokale System des Beamers drehen
    const lx = dx * Math.cos(a) + dy * Math.sin(a)
    const lz = -dx * Math.sin(a) + dy * Math.cos(a)
    const sh = Math.min(near.size.h - 0.5, near.size.w * 0.5)
    return { item: near, x: lx, z: lz, y: near.size.h - 0.08 - sh / 2, w: near.size.w - 0.16, h: sh }
  }, [floor.furniture, item.position.x, item.position.y, item.rotation])
  const on = screen ? deviceState(screen.item)?.kind === 'media' && (deviceState(screen.item) as { on: boolean }).on : false
  const lensY = h - 0.42
  const beam = useMemo(() => {
    if (!screen) return null
    // Pyramide von der Linse zu den vier Ecken der Leinwand
    const lens = new THREE.Vector3(0, lensY, d / 2)
    const cx = screen.x
    const cz = screen.z
    const n = new THREE.Vector3(cx, 0, cz).normalize()
    const side = new THREE.Vector3(-n.z, 0, n.x).multiplyScalar(screen.w / 2)
    const c = new THREE.Vector3(cx, screen.y, cz).addScaledVector(n, -0.06)
    const corners = [c.clone().add(side).setY(screen.y + screen.h / 2), c.clone().sub(side).setY(screen.y + screen.h / 2), c.clone().sub(side).setY(screen.y - screen.h / 2), c.clone().add(side).setY(screen.y - screen.h / 2)]
    const g = new THREE.BufferGeometry()
    const verts: number[] = []
    for (let i = 0; i < 4; i++) {
      const a = corners[i]
      const b = corners[(i + 1) % 4]
      verts.push(lens.x, lens.y, lens.z, a.x, a.y, a.z, b.x, b.y, b.z)
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    g.computeVertexNormals()
    return g
  }, [screen, lensY, d])
  const beamMat = useRef<THREE.MeshBasicMaterial>(null)
  const lens = useRef<THREE.MeshStandardMaterial>(null)
  const shown = useRef(on ? 1 : 0)
  useFrame((st, dt) => {
    shown.current += ((on ? 1 : 0) - shown.current) * Math.min(1, dt * 3)
    const flicker = 0.92 + 0.08 * Math.sin(st.clock.elapsedTime * 13)
    if (beamMat.current) beamMat.current.opacity = 0.07 * shown.current * flicker
    if (lens.current) lens.current.emissiveIntensity = 3 * shown.current
  })
  const body = tint(modern, selected, '#f2f2f0', 'light')
  return (
    <group>
      <mesh position={[0, h - 0.17, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.34, 10]} />
        <Std c="#3a3a3e" r={0.5} m={0.4} />
      </mesh>
      <mesh position={[0, h - 0.02, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.03, 20]} />
        <Std c="#3a3a3e" r={0.5} m={0.4} />
      </mesh>
      <mesh position={[0, lensY, 0]} castShadow>
        <boxGeometry args={[w, 0.16, d]} />
        <Std c={body} r={0.35} />
      </mesh>
      <mesh position={[0, lensY, d / 2 + 0.015]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.055, 0.04, 24]} />
        <Std c="#1d1d20" r={0.3} />
      </mesh>
      <mesh position={[0, lensY, d / 2 + 0.036]}>
        <circleGeometry args={[0.038, 24]} />
        <meshStandardMaterial ref={lens} color="#22324a" emissive="#dff1ff" emissiveIntensity={0} roughness={0.1} toneMapped={false} />
      </mesh>
      {beam && (
        <mesh geometry={beam} renderOrder={3}>
          <meshBasicMaterial ref={beamMat} color="#d9ecff" transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
        </mesh>
      )}
    </group>
  )
}

let signTex: THREE.CanvasTexture | null = null
function popcornSign() {
  if (signTex) return signTex
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#d62828'
  g.fillRect(0, 0, 256, 64)
  g.fillStyle = '#ffd166'
  g.font = 'bold 40px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('POPCORN', 128, 34)
  signTex = new THREE.CanvasTexture(c)
  signTex.colorSpace = THREE.SRGBColorSpace
  return signTex
}

/** Popcornmaschine auf rotem Wagen: Glaskasten voller Popcorn, im Topf hüpfen Körner */
export function Popcorn({ item, modern, selected }: ModelProps) {
  const { w, d, h } = item.size
  const red = tint(modern, selected, '#d62828', 'mid')
  const gold = tint(modern, selected, '#f2c14e', 'light')
  const kernels = useMemo(() => {
    const rnd = seeded(item.id)
    return Array.from({ length: 70 }, () => new THREE.Vector3((rnd() - 0.5) * (w - 0.1), 0.84 + rnd() * rnd() * 0.18, (rnd() - 0.5) * (d - 0.1)))
  }, [item.id, w, d])
  const corn = useRef<THREE.InstancedMesh>(null)
  const pops = useRef<THREE.Group>(null)
  const geo = shared('popcorn-kernel', () => new THREE.IcosahedronGeometry(1, 0))
  useFrame((st) => {
    const t = st.clock.elapsedTime
    const m = new THREE.Matrix4()
    if (corn.current && !corn.current.userData.done) {
      kernels.forEach((p, i) => corn.current!.setMatrixAt(i, m.makeScale(0.018, 0.016, 0.018).setPosition(p)))
      corn.current.instanceMatrix.needsUpdate = true
      corn.current.computeBoundingSphere()
      corn.current.userData.done = true
    }
    pops.current?.children.forEach((c, i) => {
      const ph = (t * 1.3 + i * 0.37) % 1
      c.position.y = 1.12 + Math.sin(ph * Math.PI) * 0.12
    })
  })
  return (
    <group>
      {/* Wagen mit Rädern */}
      <mesh position={[0, 0.47, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, 0.7, d]} />
        <Std c={red} r={0.45} />
      </mesh>
      <mesh position={[0, 0.6, d / 2 + 0.002]}>
        <planeGeometry args={[w - 0.06, (w - 0.06) / 4]} />
        <meshStandardMaterial map={modern ? popcornSign() : null} color={modern ? '#ffffff' : '#e4d8c6'} roughness={0.6} />
      </mesh>
      {[-1, 1].flatMap((s) => [-1, 1].map((u) => (
        <mesh key={`${s}${u}`} position={[s * (w / 2 - 0.06), 0.06, u * (d / 2 - 0.08)]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.06, 0.06, 0.03, 20]} />
          <Std c="#2b2b2e" r={0.6} />
        </mesh>
      )))}
      {/* Glaskasten mit goldenem Rahmen */}
      <mesh position={[0, 1.07, 0]}>
        <boxGeometry args={[w - 0.04, 0.5, d - 0.04]} />
        <meshPhysicalMaterial color="#eef7ff" roughness={0.05} transparent opacity={0.18} depthWrite={false} />
      </mesh>
      {[-1, 1].flatMap((s) => [-1, 1].map((u) => (
        <mesh key={`p${s}${u}`} position={[s * (w / 2 - 0.02), 1.07, u * (d / 2 - 0.02)]}>
          <boxGeometry args={[0.03, 0.5, 0.03]} />
          <Std c={gold} r={0.3} m={0.7} />
        </mesh>
      )))}
      <instancedMesh ref={corn} args={[geo, undefined, kernels.length]}>
        <Std c={tint(modern, selected, '#fff3c4', 'light')} r={0.9} flat />
      </instancedMesh>
      {/* Topf mit hüpfenden Körnern */}
      <mesh position={[0, 1.22, 0]}>
        <cylinderGeometry args={[0.08, 0.06, 0.09, 20]} />
        <Std c="#c9ccd1" r={0.25} m={0.8} />
      </mesh>
      <group ref={pops}>
        {Array.from({ length: 5 }, (_, i) => (
          <mesh key={i} geometry={geo} position={[(i - 2) * 0.025, 1.15, ((i % 2) - 0.5) * 0.03]} scale={0.016}>
            <Std c="#fff3c4" r={0.9} flat />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 1.37, 0]} castShadow>
        <boxGeometry args={[w, 0.08, d]} />
        <Std c={red} r={0.45} />
      </mesh>
      <mesh position={[0, h - 0.04, 0]} castShadow>
        <coneGeometry args={[w * 0.35, 0.12, 4]} />
        <Std c={gold} r={0.3} m={0.7} />
      </mesh>
    </group>
  )
}
