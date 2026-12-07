import { Edges, RoundedBox } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { furnitureParts, type Part } from '../../core/catalog'
import { centroid, dist, wallPieces } from '../../core/geometry'
import type { Floor, Furniture, Opening, Room, Vec2, Wall } from '../../core/model'
import type { Look3d, Selection } from '../../app/store'
import { finishFor, floorKind, SURFACES, tileTexture, woodTexture, type Finish } from './materials'

/**
 * Das Gebäude in 3D, direkt aus dem Datenmodell. Zwei Darstellungen:
 * modern (Materialien, Türen, Fensterrahmen, Sockelleisten, Decken im Rundgang) und Ton-Modell (matt mit Kanten).
 * Plan (x, y) wird zu 3D (x, Höhe, z = y).
 */

const CLAY = { wall: '#f2ede5', floor: '#e4d8c6', base: '#d8cab8', soft: '#f3eee6', dark: '#b2a491', edge: '#5f564c', glass: '#bcd3e6' } as const
const SELECTED = '#8fb0ff'
const LOW_WALL = 1.05
const SLAB = 0.08
/** Klicks unterscheiden sich vom Drehen der Ansicht durch kaum bewegten Zeiger */
const isClick = (e: ThreeEvent<MouseEvent>) => e.delta < 6

export interface BuildingEvents {
  onRoom?: (room: Room, point: THREE.Vector3, e: ThreeEvent<MouseEvent>) => void
  onSelect?: (sel: Selection) => void
}

interface Ctx extends BuildingEvents {
  look: Look3d
  selection: Selection | null
}

function Mat({ f, selected, side }: { f: Finish; selected?: boolean; side?: THREE.Side }) {
  return (
    <meshStandardMaterial
      color={selected ? SELECTED : f.color}
      roughness={f.roughness}
      metalness={f.metalness ?? 0}
      emissive={f.emissive ?? '#000000'}
      emissiveIntensity={f.emissiveIntensity ?? 0}
      transparent={f.opacity !== undefined}
      opacity={f.opacity ?? 1}
      side={side}
    />
  )
}

function ClayLines() {
  return <Edges threshold={20} color={CLAY.edge} transparent opacity={0.45} />
}

function polygonShape(poly: readonly Vec2[]) {
  return new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x, -p.y)))
}

function RoomFloor({ room, elevation, ctx, walk }: { room: Room; elevation: number; ctx: Ctx; walk: boolean }) {
  const geo = useMemo(() => new THREE.ExtrudeGeometry(polygonShape(room.polygon), { depth: SLAB, bevelEnabled: false }), [room.polygon])
  useEffect(() => () => geo.dispose(), [geo])
  const sel = ctx.selection?.kind === 'room' && ctx.selection.id === room.id && !walk
  const modern = ctx.look === 'modern'
  const map = modern ? (floorKind(room.name) === 'tiles' ? tileTexture() : woodTexture()) : null
  return (
    <mesh
      geometry={geo}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, elevation - SLAB, 0]}
      receiveShadow
      onClick={(e) => {
        if (!isClick(e)) return
        e.stopPropagation()
        ctx.onRoom?.(room, e.point, e)
      }}
    >
      {modern ? (
        <meshStandardMaterial map={map} color={sel ? '#c9d6ff' : '#ffffff'} roughness={floorKind(room.name) === 'tiles' ? 0.35 : 0.55} />
      ) : (
        <meshStandardMaterial color={sel ? SELECTED : CLAY.floor} roughness={1} />
      )}
      {!modern && <ClayLines />}
    </mesh>
  )
}

function Ceiling({ room, height }: { room: Room; height: number }) {
  const geo = useMemo(() => new THREE.ShapeGeometry(polygonShape(room.polygon)), [room.polygon])
  useEffect(() => () => geo.dispose(), [geo])
  const c = centroid(room.polygon)
  return (
    <group>
      <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, height, 0]} castShadow>
        <meshStandardMaterial color={SURFACES.ceiling.color} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* Deckenleuchte mit warmem Licht */}
      <mesh position={[c.x, height - 0.03, c.y]}>
        <cylinderGeometry args={[0.18, 0.2, 0.05, 32]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffe6c4" emissiveIntensity={1.6} />
      </mesh>
      <pointLight position={[c.x, height - 0.25, c.y]} intensity={5} decay={2} distance={10} color="#fff0dc" />
    </group>
  )
}

function Box({ size, position, f, rotation, castShadow = true }: { size: [number, number, number]; position: [number, number, number]; f: Finish; rotation?: [number, number, number]; castShadow?: boolean }) {
  return (
    <mesh position={position} rotation={rotation} castShadow={castShadow} receiveShadow>
      <boxGeometry args={size} />
      <Mat f={f} />
    </mesh>
  )
}

function WindowModel({ o, t, cut }: { o: Opening; t: number; cut: number }) {
  const h = Math.min(o.height, cut - o.sill)
  if (h <= 0.02) return null
  const fw = 0.06
  const x0 = o.offset - o.width / 2
  const x1 = o.offset + o.width / 2
  const y0 = o.sill
  const y1 = o.sill + h
  const d = Math.min(0.08, t)
  const frame = SURFACES.frame
  return (
    <group>
      <Box size={[o.width, fw, d]} position={[o.offset, y0 + fw / 2, 0]} f={frame} />
      {y1 >= o.sill + o.height - 1e-6 && <Box size={[o.width, fw, d]} position={[o.offset, y1 - fw / 2, 0]} f={frame} />}
      <Box size={[fw, h, d]} position={[x0 + fw / 2, y0 + h / 2, 0]} f={frame} />
      <Box size={[fw, h, d]} position={[x1 - fw / 2, y0 + h / 2, 0]} f={frame} />
      {o.width > 1.05 && <Box size={[fw * 0.8, h, d]} position={[o.offset, y0 + h / 2, 0]} f={frame} />}
      <mesh position={[o.offset, y0 + h / 2, 0]}>
        <boxGeometry args={[o.width - 2 * fw, h - 2 * fw, 0.01]} />
        <meshPhysicalMaterial color={SURFACES.glass.color} roughness={0.02} metalness={0} transparent opacity={0.16} envMapIntensity={1.5} />
      </mesh>
      {/* Fensterbank innen und außen */}
      {o.sill > 0.05 && <Box size={[o.width + 0.08, 0.025, t + 0.1]} position={[o.offset, y0 - 0.0125, 0]} f={SURFACES.baseboard} />}
    </group>
  )
}

function DoorModel({ o, t, wallHeight }: { o: Opening; t: number; wallHeight: number }) {
  const h = Math.min(o.height, wallHeight)
  const z = 0.045
  const x0 = o.offset - o.width / 2
  const x1 = o.offset + o.width / 2
  const frame = SURFACES.frame
  const leafW = o.width - 2 * z - 0.01
  const open = (78 * Math.PI) / 180
  return (
    <group>
      <Box size={[z, h, t + 0.03]} position={[x0 + z / 2, h / 2, 0]} f={frame} />
      <Box size={[z, h, t + 0.03]} position={[x1 - z / 2, h / 2, 0]} f={frame} />
      <Box size={[o.width, z, t + 0.03]} position={[o.offset, h - z / 2, 0]} f={frame} />
      {o.kind === 'door' && (
        <group position={[x0 + z, 0, t / 2]} rotation={[0, -open, 0]}>
          <Box size={[leafW, h - z - 0.01, 0.04]} position={[leafW / 2, (h - z) / 2, 0.02]} f={SURFACES.door} />
          <Box size={[0.12, 0.02, 0.02]} position={[leafW - 0.1, 1.05, 0.06]} f={SURFACES.handle} castShadow={false} />
          <Box size={[0.12, 0.02, 0.02]} position={[leafW - 0.1, 1.05, -0.02]} f={SURFACES.handle} castShadow={false} />
        </group>
      )}
    </group>
  )
}

function WallModel({ wall, openings, elevation, cut, ctx }: { wall: Wall; openings: Opening[]; elevation: number; cut: number; ctx: Ctx }) {
  const len = dist(wall.a, wall.b)
  if (len < 1e-6) return null
  const angle = -Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x)
  const top = Math.min(cut, wall.height)
  const t = wall.thickness
  const modern = ctx.look === 'modern'
  const sel = ctx.selection?.kind === 'wall' && ctx.selection.id === wall.id
  const pieces = wallPieces(len, wall.height, openings)
    .map((p) => ({ ...p, top: Math.min(p.top, top) }))
    .filter((p) => p.top - p.bottom > 1e-4)
    // Ecken schließen: an den Wandenden um die halbe Stärke verlängern
    .map((p) => ({ ...p, from: p.from < 1e-6 ? -t / 2 : p.from, to: p.to > len - 1e-6 ? len + t / 2 : p.to }))
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isClick(e) || !ctx.onSelect) return
    e.stopPropagation()
    ctx.onSelect({ kind: 'wall', id: wall.id })
  }
  const wallFinish: Finish = modern ? SURFACES.wall : { color: CLAY.wall, roughness: 1 }
  return (
    <group position={[wall.a.x, elevation, wall.a.y]} rotation={[0, angle, 0]}>
      {pieces.map((p, i) => (
        <mesh key={i} position={[(p.from + p.to) / 2, (p.bottom + p.top) / 2, 0]} castShadow receiveShadow onClick={onClick}>
          <boxGeometry args={[p.to - p.from, p.top - p.bottom, t]} />
          <Mat f={wallFinish} selected={sel} />
          {!modern && <ClayLines />}
        </mesh>
      ))}
      {modern &&
        pieces
          .filter((p) => p.bottom < 1e-6)
          .map((p, i) => <Box key={`b${i}`} size={[p.to - p.from, 0.07, t + 0.024]} position={[(p.from + p.to) / 2, 0.035, 0]} f={SURFACES.baseboard} castShadow={false} />)}
      {openings.map((o) =>
        o.kind === 'window' ? (
          modern ? (
            <WindowModel key={o.id} o={o} t={t} cut={top} />
          ) : (
            o.sill < top && (
              <mesh key={o.id} position={[o.offset, o.sill + Math.min(o.height, top - o.sill) / 2, 0]}>
                <boxGeometry args={[o.width, Math.min(o.height, top - o.sill), 0.02]} />
                <meshStandardMaterial color={CLAY.glass} transparent opacity={0.45} roughness={0.2} />
              </mesh>
            )
          )
        ) : modern && top >= o.height ? (
          <DoorModel key={o.id} o={o} t={t} wallHeight={wall.height} />
        ) : null,
      )}
    </group>
  )
}

function PartMesh({ part, shape, index, selected, modern }: { part: Part; shape: string; index: number; selected: boolean; modern: boolean }) {
  const f: Finish = modern ? finishFor(shape, part.tone, index) : { color: part.tone === 'soft' || part.tone === 'light' ? CLAY.soft : part.tone === 'dark' ? CLAY.dark : CLAY.base, roughness: 1 }
  const y = part.y + part.h / 2
  const cast = part.tone !== 'glass' && !(shape === 'rug')
  if (part.kind === 'box' && modern && f.rounded && Math.min(part.w, part.h, part.d) > 0.04) {
    const r = Math.min(0.045, Math.min(part.w, part.h, part.d) / 3)
    return (
      <RoundedBox args={[part.w, part.h, part.d]} radius={r} smoothness={3} position={[part.x, y, part.z]} castShadow={cast} receiveShadow>
        <Mat f={f} selected={selected} />
      </RoundedBox>
    )
  }
  return (
    <mesh position={[part.x, y, part.z]} castShadow={cast} receiveShadow scale={part.kind === 'box' ? 1 : [part.w, part.h, part.d]}>
      {part.kind === 'box' && <boxGeometry args={[part.w, part.h, part.d]} />}
      {part.kind === 'cyl' && <cylinderGeometry args={[0.5, 0.5, 1, 40]} />}
      {part.kind === 'ball' && <icosahedronGeometry args={[0.5, 3]} />}
      <Mat f={f} selected={selected} />
      {!modern && part.kind === 'box' && <ClayLines />}
    </mesh>
  )
}

function FurnitureModel({ item, elevation, ctx }: { item: Furniture; elevation: number; ctx: Ctx }) {
  const parts = useMemo(() => furnitureParts(item.shape, item.size), [item.shape, item.size])
  const sel = ctx.selection?.kind === 'furniture' && ctx.selection.id === item.id
  return (
    <group
      position={[item.position.x, elevation, item.position.y]}
      rotation={[0, (-item.rotation * Math.PI) / 180, 0]}
      onClick={(e) => {
        if (!isClick(e) || !ctx.onSelect) return
        e.stopPropagation()
        ctx.onSelect({ kind: 'furniture', id: item.id })
      }}
    >
      {parts.map((p, i) => (
        <PartMesh key={i} part={p} shape={item.shape} index={i} selected={sel} modern={ctx.look === 'modern'} />
      ))}
    </group>
  )
}

export function FloorModel({
  floor,
  look,
  selection,
  low,
  walk,
  ...events
}: {
  floor: Floor
  look: Look3d
  selection: Selection | null
  /** Wände auf Brüstungshöhe schneiden (Puppenhaus) */
  low: boolean
  /** Rundgang: Decken und Deckenleuchten */
  walk: boolean
} & BuildingEvents) {
  const ctx: Ctx = { look, selection, ...events }
  const wallH = floor.walls.length ? Math.min(...floor.walls.map((w) => w.height)) : 2.5
  return (
    <group>
      {floor.rooms.map((r) => (
        <RoomFloor key={r.id} room={r} elevation={floor.elevation} ctx={ctx} walk={walk} />
      ))}
      {floor.walls.map((w) => (
        <WallModel key={w.id} wall={w} openings={floor.openings.filter((o) => o.wallId === w.id)} elevation={floor.elevation} cut={low ? LOW_WALL : Infinity} ctx={ctx} />
      ))}
      {floor.furniture
        .filter((f) => !low || furnitureParts(f.shape, f.size).some((p) => p.y < LOW_WALL))
        .map((f) => (
          <FurnitureModel key={f.id} item={f} elevation={floor.elevation} ctx={ctx} />
        ))}
      {walk && floor.rooms.map((r) => <Ceiling key={r.id} room={r} height={floor.elevation + wallH} />)}
    </group>
  )
}
