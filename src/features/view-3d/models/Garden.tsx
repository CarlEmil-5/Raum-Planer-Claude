import { useMemo } from 'react'
import * as THREE from 'three'
import { PerchedBird } from './Animals'
import { Rod } from './Stairs'
import { seeded, tint, type ModelProps } from './common'
import { Std } from './Std'

/** Gartenausstattung: gestreifter Sonnenschirm, bunte Lichterkette, Vogelhaus und Vogeltränke */

/** Sonnenschirm mit abwechselnd farbigen Bahnen */
export function Parasol({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  const geo = useMemo(() => {
    const segs = 8
    const g = new THREE.ConeGeometry(w / 2, 0.42, segs * 2, 1, true).toNonIndexed()
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const a = new THREE.Color(modern ? '#ff6b6b' : '#e4d8c6')
    const b = new THREE.Color(modern ? '#fff6e5' : '#f3eee6')
    if (selected) {
      a.set('#8fb0ff')
      b.set('#8fb0ff')
    }
    for (let i = 0; i < pos.count; i += 3) {
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
      const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
      const seg = Math.floor(((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 2)) * segs) % segs
      const c = seg % 2 ? a : b
      for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [w, modern, selected])
  return (
    <group>
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.25, 0.28, 0.08, 24]} />
        <Std c={tint(modern, selected, '#6d7178', 'dark')} r={0.6} />
      </mesh>
      <Rod from={[0, 0.08, 0]} to={[0, h + 0.05, 0]} r={0.025} color={tint(modern, selected, '#f2efe8', 'light')} />
      <mesh geometry={geo} position={[0, h - 0.21, 0]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, h + 0.03, 0]}>
        <sphereGeometry args={[0.04, 12, 10]} />
        <Std c={tint(modern, selected, '#ff6b6b', 'mid')} r={0.5} />
      </mesh>
    </group>
  )
}

const BULBS = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ff9f1c', '#c77dff']

/** Lichterkette zwischen zwei Masten, hängt leicht durch, bunte Birnen leuchten mit dem Licht des Bereichs */
export function StringLights({ item, modern, selected, glow }: ModelProps) {
  const { w, h } = item.size
  const n = Math.max(6, Math.round(w / 0.35))
  const sag = Math.min(0.4, w * 0.06)
  const pts = useMemo(() => Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n
    return new THREE.Vector3(-w / 2 + 0.03 + t * (w - 0.06), h - 0.05 - Math.sin(t * Math.PI) * sag, 0)
  }), [n, w, h, sag])
  const wire = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-w / 2 + 0.03, h - 0.05, 0), ...pts, new THREE.Vector3(w / 2 - 0.03, h - 0.05, 0)]), 64, 0.004, 5, false), [pts, w, h])
  const post = tint(modern, selected, '#3d3f44', 'dark')
  return (
    <group>
      {[-1, 1].map((s) => (
        <Rod key={s} from={[s * (w / 2 - 0.03), 0, 0]} to={[s * (w / 2 - 0.03), h, 0]} r={0.025} color={post} />
      ))}
      <mesh geometry={wire}>
        <Std c="#2a2a2a" r={0.6} />
      </mesh>
      {pts.map((p, i) => (
        <group key={i} position={[p.x, p.y - 0.05, 0]}>
          <mesh position={[0, 0.035, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.02, 8]} />
            <Std c="#2a2a2a" r={0.6} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.03, 12, 10]} />
            <meshStandardMaterial color={modern ? BULBS[i % BULBS.length] : '#f3eee6'} emissive={BULBS[i % BULBS.length]} emissiveIntensity={modern ? 0.15 + glow * 3.2 : 0} roughness={0.3} toneMapped={!glow} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Vogelhaus auf einem Pfahl: buntes Häuschen mit Satteldach, Einflugloch, Sitzstange und zwei Vögeln */
export function Birdhouse({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  const look = useMemo(() => Math.floor(seeded(item.id)() * 4), [item.id])
  const top = h - 0.34
  const bw = w * 0.6
  const roofColor = tint(modern, selected, '#e05a4f', 'dark')
  return (
    <group>
      <mesh position={[0, top / 2, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.04, top, 10]} />
        <Std c={tint(modern, selected, '#8a6648', 'dark')} r={0.9} />
      </mesh>
      <mesh position={[0, top + 0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[bw, 0.24, bw]} />
        <Std c={tint(modern, selected, '#ffd166', 'light')} r={0.8} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * bw * 0.28, top + 0.29, 0]} rotation={[0, 0, -s * 0.62]} castShadow>
          <boxGeometry args={[bw * 0.72, 0.025, bw + 0.08]} />
          <Std c={roofColor} r={0.7} />
        </mesh>
      ))}
      {/* Giebeldreieck vorne und hinten */}
      {[-1, 1].map((s) => (
        <mesh key={`g${s}`} position={[0, top + 0.24, s * (bw / 2 - 0.001)]} rotation={[0, s < 0 ? Math.PI : 0, 0]}>
          <shapeGeometry args={[new THREE.Shape([new THREE.Vector2(-bw / 2, 0), new THREE.Vector2(bw / 2, 0), new THREE.Vector2(0, bw * 0.34)])]} />
          <Std c={tint(modern, selected, '#ffd166', 'light')} r={0.8} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[0, top + 0.15, bw / 2 + 0.002]}>
        <circleGeometry args={[0.03, 20]} />
        <Std c="#2c2420" r={1} />
      </mesh>
      <Rod from={[0, top + 0.07, bw / 2]} to={[0, top + 0.07, bw / 2 + 0.07]} r={0.006} color="#8a6648" />
      <PerchedBird y={top + 0.06} z={bw / 2 + 0.06} look={look} modern={modern} selected={selected} />
      <PerchedBird y={top + 0.33} z={0.02} look={look + 1} modern={modern} selected={selected} phase={2} />
    </group>
  )
}

/** Vogeltränke aus Stein mit Wasser und einem badenden Vogel */
export function BirdBath({ item, modern, selected }: ModelProps) {
  const { w, h } = item.size
  const stone = tint(modern, selected, '#d8d2c6', 'light')
  return (
    <group>
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[w * 0.28, w * 0.32, 0.08, 24]} />
        <Std c={stone} r={0.9} />
      </mesh>
      <mesh position={[0, (h - 0.1) / 2, 0]} castShadow>
        <cylinderGeometry args={[w * 0.1, w * 0.16, h - 0.1, 20]} />
        <Std c={stone} r={0.9} />
      </mesh>
      <mesh position={[0, h - 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[w / 2, w * 0.2, 0.12, 32]} />
        <Std c={stone} r={0.9} />
      </mesh>
      <mesh position={[0, h - 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[w / 2 - 0.04, 32]} />
        <meshStandardMaterial color={modern ? '#7cc8e0' : '#bcd3e6'} roughness={0.05} transparent opacity={0.85} />
      </mesh>
      <PerchedBird x={w / 2 - 0.05} y={h} look={1} modern={modern} selected={selected} phase={1} />
    </group>
  )
}
