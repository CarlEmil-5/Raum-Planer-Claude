import { Edges, Html, OrbitControls } from '@react-three/drei'
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { furnitureParts, type Part, type Tone } from '../../core/catalog'
import { bounds, centroid, dist, pointInPolygon, wallPieces } from '../../core/geometry'
import type { Floor, Furniture, Home, Opening, Room, Wall } from '../../core/model'
import { useStore, type Scope3d, type Selection } from '../../app/store'

/**
 * 3D-Ansicht im Ton-Modell-Stil: matte, helle Körper mit feinen Kanten, weiche Schatten.
 * Plan (x, y) wird zu 3D (x, Höhe, z = y). Alles wird direkt aus dem Datenmodell abgeleitet.
 */

const CLAY = {
  wall: '#f2ede5',
  floor: '#e4d8c6',
  ground: '#dcd6cc',
  base: '#d8cab8',
  soft: '#f3eee6',
  dark: '#b2a491',
  edge: '#5f564c',
  glass: '#bcd3e6',
  selected: '#8fb0ff',
} as const
const TONE: Record<Tone, string> = { base: CLAY.base, soft: CLAY.soft, dark: CLAY.dark }
/** Höhe der Schnittkante bei niedrigen Wänden */
const LOW_WALL = 1.05
const SLAB = 0.08

/** Klicks unterscheiden sich vom Drehen der Ansicht durch kaum bewegten Zeiger */
const isClick = (e: ThreeEvent<MouseEvent>) => e.delta < 6

function useSelect(sel: Selection) {
  const select = useStore((s) => s.select)
  return (e: ThreeEvent<MouseEvent>) => {
    if (!isClick(e)) return
    e.stopPropagation()
    select(sel)
  }
}

function Lines() {
  return <Edges threshold={20} color={CLAY.edge} transparent opacity={0.45} />
}

function RoomSlab({ room, elevation, floorId, selected, label }: { room: Room; elevation: number; floorId: string; selected: boolean; label: boolean }) {
  const select = useStore((s) => s.select)
  const setFloor = useStore((s) => s.setFloor)
  const geo = useMemo(() => {
    const shape = new THREE.Shape(room.polygon.map((p) => new THREE.Vector2(p.x, -p.y)))
    return new THREE.ExtrudeGeometry(shape, { depth: SLAB, bevelEnabled: false })
  }, [room.polygon])
  useEffect(() => () => geo.dispose(), [geo])
  const c = centroid(room.polygon)
  return (
    <group>
      <mesh
        geometry={geo}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, elevation - SLAB, 0]}
        receiveShadow
        onClick={(e) => {
          if (!isClick(e)) return
          e.stopPropagation()
          setFloor(floorId)
          select({ kind: 'room', id: room.id })
        }}
      >
        <meshStandardMaterial color={selected ? CLAY.selected : CLAY.floor} roughness={1} />
        <Lines />
      </mesh>
      {label && (
        <Html position={[c.x, elevation + 0.05, c.y]} center zIndexRange={[10, 0]} className="label3d">
          {room.name}
        </Html>
      )}
    </group>
  )
}

function WallModel({ wall, openings, elevation, low, selected }: { wall: Wall; openings: Opening[]; elevation: number; low: boolean; selected: boolean }) {
  const onClick = useSelect({ kind: 'wall', id: wall.id })
  const len = dist(wall.a, wall.b)
  if (len < 1e-6) return null
  const ux = (wall.b.x - wall.a.x) / len
  const uy = (wall.b.y - wall.a.y) / len
  const angle = -Math.atan2(uy, ux)
  const cut = low ? Math.min(LOW_WALL, wall.height) : wall.height
  const t = wall.thickness
  const pieces = wallPieces(len, wall.height, openings)
    .map((p) => ({ ...p, top: Math.min(p.top, cut) }))
    .filter((p) => p.top - p.bottom > 1e-4)
    // Ecken schließen: an den Wandenden um die halbe Stärke verlängern
    .map((p) => ({ ...p, from: p.from < 1e-6 ? -t / 2 : p.from, to: p.to > len - 1e-6 ? len + t / 2 : p.to }))
  return (
    <group position={[wall.a.x, elevation, wall.a.y]} rotation={[0, angle, 0]}>
      {pieces.map((p, i) => (
        <mesh key={i} position={[(p.from + p.to) / 2, (p.bottom + p.top) / 2, 0]} castShadow receiveShadow onClick={onClick}>
          <boxGeometry args={[p.to - p.from, p.top - p.bottom, t]} />
          <meshStandardMaterial color={selected ? CLAY.selected : CLAY.wall} roughness={1} />
          <Lines />
        </mesh>
      ))}
      {openings
        .filter((o) => o.kind === 'window' && o.sill < cut)
        .map((o) => (
          <mesh key={o.id} position={[o.offset, o.sill + Math.min(o.height, cut - o.sill) / 2, 0]}>
            <boxGeometry args={[o.width, Math.min(o.height, cut - o.sill), 0.02]} />
            <meshStandardMaterial color={CLAY.glass} transparent opacity={0.45} roughness={0.2} />
          </mesh>
        ))}
    </group>
  )
}

function PartMesh({ part, color }: { part: Part; color: string }) {
  const y = part.y + part.h / 2
  return (
    <mesh position={[part.x, y, part.z]} castShadow receiveShadow scale={part.kind === 'box' ? 1 : [part.w, part.h, part.d]}>
      {part.kind === 'box' && <boxGeometry args={[part.w, part.h, part.d]} />}
      {part.kind === 'cyl' && <cylinderGeometry args={[0.5, 0.5, 1, 32]} />}
      {part.kind === 'ball' && <sphereGeometry args={[0.5, 24, 16]} />}
      <meshStandardMaterial color={color} roughness={1} />
      {part.kind === 'box' && <Lines />}
    </mesh>
  )
}

function FurnitureModel({ item, elevation, selected }: { item: Furniture; elevation: number; selected: boolean }) {
  const onClick = useSelect({ kind: 'furniture', id: item.id })
  const parts = useMemo(() => furnitureParts(item.shape, item.size), [item.shape, item.size])
  return (
    <group position={[item.position.x, elevation, item.position.y]} rotation={[0, (-item.rotation * Math.PI) / 180, 0]} onClick={onClick}>
      {parts.map((p, i) => (
        <PartMesh key={i} part={p} color={selected ? CLAY.selected : TONE[p.tone]} />
      ))}
    </group>
  )
}

function FloorModel({ floor, low, selection, labels }: { floor: Floor; low: boolean; selection: Selection | null; labels: boolean }) {
  const isSel = (kind: string, id: string) => selection?.kind === kind && selection.id === id
  return (
    <group>
      {floor.rooms.map((r) => (
        <RoomSlab key={r.id} room={r} elevation={floor.elevation} floorId={floor.id} selected={isSel('room', r.id)} label={labels} />
      ))}
      {floor.walls.map((w) => (
        <WallModel key={w.id} wall={w} openings={floor.openings.filter((o) => o.wallId === w.id)} elevation={floor.elevation} low={low} selected={isSel('wall', w.id)} />
      ))}
      {floor.furniture.map((f) => (
        <FurnitureModel key={f.id} item={f} elevation={floor.elevation} selected={isSel('furniture', f.id)} />
      ))}
    </group>
  )
}

/** Blickpunkt und Abstand für den gewählten Ausschnitt */
function frame(home: Home, floors: Floor[], scope: Scope3d, room: Room | null) {
  const pts = room ? room.polygon : floors.flatMap((f) => [...f.walls.flatMap((w) => [w.a, w.b]), ...f.rooms.flatMap((r) => r.polygon)])
  const b = bounds(pts) ?? { min: { x: 0, y: 0 }, max: { x: 6, y: 5 } }
  const lo = Math.min(...floors.map((f) => f.elevation))
  const hi = Math.max(...floors.map((f) => f.elevation)) + 2.5
  const cx = (b.min.x + b.max.x) / 2
  const cz = (b.min.y + b.max.y) / 2
  const span = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, scope === 'house' ? hi - lo : 0, 3)
  void home
  return { target: new THREE.Vector3(cx, scope === 'house' ? (lo + hi) / 2 : lo + 0.6, cz), radius: span }
}

function CameraRig({ target, radius }: { target: THREE.Vector3; radius: number }) {
  const get = useThree((s) => s.get)
  const ready = useThree((s) => Boolean(s.controls))
  useEffect(() => {
    const { camera } = get()
    const controls = get().controls as { target: THREE.Vector3; update: () => void } | null
    const dir = new THREE.Vector3(0.55, 0.95, 1).normalize()
    camera.position.copy(target).addScaledVector(dir, radius * 1.35 + 2)
    camera.near = 0.05
    camera.far = 500
    camera.updateProjectionMatrix()
    if (controls) {
      controls.target.copy(target)
      controls.update()
    }
  }, [get, ready, target, radius])
  return null
}

export default function View3D({ home, floorId }: { home: Home; floorId: string }) {
  const scope = useStore((s) => s.scope3d)
  const low = useStore((s) => s.lowWalls)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)

  const current = home.floors.find((f) => f.id === floorId) ?? home.floors[0]
  const floors = scope === 'house' ? home.floors : [current]
  const room =
    scope === 'room'
      ? (current.rooms.find((r) => selection?.kind === 'room' && r.id === selection.id) ??
        current.rooms.find((r) => { const f = selection?.kind === 'furniture' && current.furniture.find((x) => x.id === selection.id); return f ? pointInPolygon(f.position, r.polygon) : false }) ??
        current.rooms[0] ??
        null)
      : null

  // Kamera nur neu ausrichten, wenn sich Ausschnitt, Etage oder Raum ändern, nicht bei jeder Bearbeitung
  const frameKey = `${scope}|${current.id}|${room?.id ?? ''}`
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { target, radius } = useMemo(() => frame(home, floors, scope, room), [frameKey])
  const lightPos: [number, number, number] = [target.x + radius * 0.6, target.y + radius * 1.2 + 6, target.z + radius * 0.4]

  return (
    <div className="view3d">
      <Canvas shadows flat dpr={[1, 2]} camera={{ fov: 40, position: [10, 10, 10] }} onPointerMissed={(e) => e.type === 'click' && select(null)}>
        <color attach="background" args={[CLAY.ground]} />
        <hemisphereLight args={['#fffaf3', '#b9ad9c', 1.15]} />
        <ambientLight intensity={0.25} />
        <directionalLight
          castShadow
          position={lightPos}
          intensity={1.5}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
          shadow-camera-left={-radius}
          shadow-camera-right={radius}
          shadow-camera-top={radius}
          shadow-camera-bottom={-radius}
          shadow-camera-far={radius * 4 + 40}
          target-position={[target.x, 0, target.z]}
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[target.x, Math.min(...floors.map((f) => f.elevation)) - SLAB - 0.002, target.z]} receiveShadow>
          <planeGeometry args={[400, 400]} />
          <meshStandardMaterial color={CLAY.ground} roughness={1} />
        </mesh>
        {floors.map((f) => (
          <FloorModel key={f.id} floor={f} low={low && (scope !== 'house' || f.id === current.id)} selection={selection} labels={scope !== 'house' || f.id === current.id} />
        ))}
        <OrbitControls makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI / 2 - 0.05} minDistance={1} maxDistance={120} />
        <CameraRig target={target} radius={radius} />
      </Canvas>
    </div>
  )
}
