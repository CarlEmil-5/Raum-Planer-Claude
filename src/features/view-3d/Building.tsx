import { Edges, RoundedBox } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { deviceState, press } from '../../app/devices'
import { pressCancel, pressEnd, pressStart } from '../../app/gestures'
import { isClimate, isSensor, TEMP_RANGE, tapOpensOptions, type ClimateState, type Controllable } from '../../core/devices'
import { fixturePose, isSwitch } from '../../core/fixtures'
import * as THREE from 'three'
import { furnitureParts, isAnimalArt, type Part } from '../../core/catalog'
import { bounds, dist, distToSegment, labelPoint, pointInPolygon, wallPieces } from '../../core/geometry'
import type { Fixture, Floor, FloorSurface, Furniture, Opening, Room, Vec2, Wall } from '../../core/model'
import { ceilingHoles, floorHoles, wallEndExtensions, wallEndJoined } from '../../core/structures'
import type { Look3d, Selection } from '../../app/store'
import { animalTexture } from './artTextures'
import {
  CARPET,
  carpetTexture,
  deckTexture,
  finishFor,
  glowTexture,
  grassTexture,
  panelTexture,
  roofTexture,
  SLAT,
  starTexture,
  stoneTexture,
  surfaceOf,
  tvTexture,
  desktopTexture,
  slatTexture,
  SURFACES,
  tileTexture,
  woodTexture,
  type Finish,
} from './materials'
import { CUSTOM_MODELS } from './models'

/**
 * Das Gebäude in 3D, direkt aus dem Datenmodell. Zwei Darstellungen:
 * modern (Materialien, Türen, Fensterrahmen, Sockelleisten, Decken im Rundgang) und Ton-Modell (matt mit Kanten).
 * Plan (x, y) wird zu 3D (x, Höhe, z = y).
 */

const CLAY = { wall: '#f2ede5', floor: '#e4d8c6', base: '#d8cab8', soft: '#f3eee6', dark: '#b2a491', edge: '#5f564c', glass: '#bcd3e6' } as const
const SELECTED = '#8fb0ff'
const LOW_WALL = 1.05
export const SLAB = 0.08
/** Klicks unterscheiden sich vom Drehen der Ansicht durch kaum bewegten Zeiger */
const isClick = (e: ThreeEvent<MouseEvent>) => e.delta < 6

export interface BuildingEvents {
  onRoom?: (room: Room, point: THREE.Vector3, e: ThreeEvent<MouseEvent>) => void
  onSelect?: (sel: Selection) => void
  /** Optionen eines Geräts öffnen (Doppeltippen, langes Drücken) */
  onDeviceOptions?: (floorId: string, id: string) => void
  /** Hauszentrale öffnen (Hauspanel antippen) */
  onHub?: () => void
  /** Hund angetippt (nur im Rundgang): Hundemenü öffnen */
  onPet?: (id: string) => void
}

interface Ctx extends BuildingEvents {
  floorId: string
  look: Look3d
  selection: Selection | null
  rooms: Room[]
  /** Außenfarbe der Etage (Fassade) */
  facade: string
  /** Nur Kulisse (andere Etage im Rundgang): nichts bedienbar */
  shell: boolean
  /** Wie weit jedes Fenster per Rollladen geschlossen ist (0 bis 1) */
  shutters: Map<string, number>
}

function Mat({ f, selected, side, glow = 1 }: { f: Finish; selected?: boolean; side?: THREE.Side; glow?: number }) {
  return (
    <meshStandardMaterial
      color={selected ? SELECTED : f.color}
      roughness={f.roughness}
      metalness={f.metalness ?? 0}
      emissive={f.emissive ?? '#000000'}
      // Lampenschirme leuchten nur, wenn ihr Raumlicht an ist (glow 0 bis 1); kräftig genug für einen weichen Schein (Bloom)
      emissiveIntensity={f.emissive ? (f.emissiveIntensity ?? 0) * (0.08 + 2.4 * glow) : 0}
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

/** Umriss mit Löchern (Treppenöffnungen, Becken) als Fläche */
function holedShape(poly: readonly Vec2[], holes: readonly Vec2[][]) {
  const shape = polygonShape(poly)
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, -p.y))))
  return shape
}

/** Bodenbelag: Holz, Fliesen, Teppich, Rasen, Steinplatten oder Holzdeck, stilisiert (keine Fotos) */
function surfaceLook(surface: FloorSurface): { map: THREE.Texture; color: string; roughness: number } {
  switch (surface) {
    case 'tiles':
      return { map: tileTexture(), color: '#ffffff', roughness: 0.35 }
    case 'grass':
      return { map: grassTexture(), color: '#ffffff', roughness: 1 }
    case 'stone':
      return { map: stoneTexture(), color: '#ffffff', roughness: 0.9 }
    case 'deck':
      return { map: deckTexture(), color: '#ffffff', roughness: 0.75 }
    case 'carpet':
      return { map: carpetTexture(), color: CARPET, roughness: 1 }
    default:
      return { map: woodTexture(), color: '#ffffff', roughness: 0.55 }
  }
}

function RoomFloor({ room, elevation, ctx, walk, holes }: { room: Room; elevation: number; ctx: Ctx; walk: boolean; holes: Vec2[][] }) {
  const key = JSON.stringify(holes)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => new THREE.ExtrudeGeometry(holedShape(room.polygon, holes), { depth: SLAB, bevelEnabled: false }), [room.polygon, key])
  useEffect(() => () => geo.dispose(), [geo])
  const sel = ctx.selection?.kind === 'room' && ctx.selection.id === room.id && !walk
  const modern = ctx.look === 'modern'
  const look = surfaceLook(surfaceOf(room))
  return (
    <mesh
      geometry={geo}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, elevation - SLAB, 0]}
      receiveShadow
      onClick={(e) => {
        if (!isClick(e) || ctx.shell) return
        e.stopPropagation()
        ctx.onRoom?.(room, e.point, e)
      }}
    >
      {modern ? (
        <meshStandardMaterial map={look.map} color={sel ? '#c9d6ff' : look.color} roughness={look.roughness} />
      ) : (
        <meshStandardMaterial color={sel ? SELECTED : room.outdoor ? '#d9d2c4' : CLAY.floor} roughness={1} />
      )}
      {!modern && <ClayLines />}
    </mesh>
  )
}

/** Decke eines Raums; im Kino als Sternenhimmel (dunkel mit leuchtenden Punkten) */
function Ceiling({ room, height, holes, stars }: { room: Room; height: number; holes: Vec2[][]; stars: boolean }) {
  const key = JSON.stringify(holes)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => new THREE.ShapeGeometry(holedShape(room.polygon, holes)), [room.polygon, key])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    // 3 mm unter der Unterseite der Decke darüber, damit beide Flächen nicht flackern
    <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, height - 0.003, 0]} castShadow>
      {stars ? (
        <meshStandardMaterial color="#141a33" roughness={1} emissive="#ffffff" emissiveMap={starTexture()} emissiveIntensity={1.8} side={THREE.DoubleSide} />
      ) : (
        <meshStandardMaterial color={SURFACES.ceiling.color} roughness={0.95} side={THREE.DoubleSide} />
      )}
    </mesh>
  )
}

/** Raumhöhe: niedrigste Wand am Umriss des Raums (Brüstungen der Dachterrasse zählen nicht für andere Räume) */
function roomHeight(floor: Floor, room: Room, fallback: number): number {
  const n = room.polygon.length
  const hs = floor.walls
    .filter((w) => {
      const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
      return room.polygon.some((p, i) => distToSegment(m, p, room.polygon[(i + 1) % n]) < 0.05)
    })
    .map((w) => w.height)
  return hs.length ? Math.min(...hs) : fallback
}

/**
 * Satteldach über einem Raum (z. B. Dachhaus auf der Dachterrasse): First über der längeren Seite,
 * 35° Neigung, 30 cm Überstand, Giebeldreiecke in Fassadenfarbe, Firstkappe, Stirnbretter und Regenrinnen.
 */
function GableRoof({ room, base, wallT, color, facade, modern }: { room: Room; base: number; wallT: number; color: string; facade: string; modern: boolean }) {
  const b = bounds(room.polygon)!
  const along = b.max.x - b.min.x >= b.max.y - b.min.y // First in x-Richtung
  const len = (along ? b.max.x - b.min.x : b.max.y - b.min.y) + wallT
  const hs = ((along ? b.max.y - b.min.y : b.max.x - b.min.x) + wallT) / 2
  const o = 0.3
  const pitch = (35 * Math.PI) / 180
  const tan = Math.tan(pitch)
  const th = 0.12
  const slope = (hs + o) / Math.cos(pitch)
  const rise = hs * tan
  const cx = (b.min.x + b.max.x) / 2
  const cz = (b.min.y + b.max.y) / 2
  const tiles = useMemo(() => {
    const t = roofTexture().clone()
    t.needsUpdate = true
    t.repeat.set(len + 2 * o, slope / 0.9)
    return t
  }, [len, slope])
  useEffect(() => () => tiles.dispose(), [tiles])
  const gable = useMemo(() => {
    const shape = new THREE.Shape([new THREE.Vector2(-hs, 0), new THREE.Vector2(hs, 0), new THREE.Vector2(0, rise)])
    const g = new THREE.ExtrudeGeometry(shape, { depth: wallT, bevelEnabled: false })
    g.translate(0, 0, -wallT / 2)
    return g
  }, [hs, rise, wallT])
  useEffect(() => () => gable.dispose(), [gable])
  const roofC = modern ? color : CLAY.dark
  const wallC = modern ? facade : CLAY.wall
  const trim = modern ? '#ffffff' : CLAY.soft
  // Mitte einer Dachfläche (lokal: x = quer zum First, Seite s = ±1)
  const xm = (hs + o) / 2
  const yUnder = rise - xm * tan
  const nx = Math.sin(pitch)
  const ny = Math.cos(pitch)
  return (
    <group position={[cx, base, cz]} rotation={[0, along ? 0 : Math.PI / 2, 0]}>
      {/* Lokal: x entlang des Firsts, z quer dazu */}
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[0, yUnder + (ny * th) / 2, sd * (xm + (nx * th) / 2)]} rotation={[sd * pitch, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[len + 2 * o, th, slope]} />
          <meshStandardMaterial attach="material-0" color={trim} roughness={0.6} />
          <meshStandardMaterial attach="material-1" color={trim} roughness={0.6} />
          <meshStandardMaterial attach="material-2" map={modern ? tiles : null} color={roofC} roughness={0.7} />
          <meshStandardMaterial attach="material-3" color={modern ? '#e9dfcf' : CLAY.soft} roughness={0.9} />
          <meshStandardMaterial attach="material-4" color={trim} roughness={0.6} />
          <meshStandardMaterial attach="material-5" color={trim} roughness={0.6} />
        </mesh>
      ))}
      {/* Giebeldreiecke auf den Stirnwänden */}
      {[-1, 1].map((sd) => (
        <mesh key={`g${sd}`} geometry={gable} position={[sd * (len / 2 - wallT / 2), 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={wallC} roughness={0.9} />
        </mesh>
      ))}
      {/* Rundes Giebelfenster */}
      {[-1, 1].map((sd) => (
        <group key={`w${sd}`} position={[sd * (len / 2 + 0.004), rise * 0.42, 0]} rotation={[0, (sd * Math.PI) / 2, 0]}>
          <mesh>
            <circleGeometry args={[Math.min(0.28, rise * 0.22), 32]} />
            <meshStandardMaterial color="#9fc7e8" roughness={0.1} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0, 0.002]}>
            <torusGeometry args={[Math.min(0.28, rise * 0.22), 0.035, 10, 32]} />
            <meshStandardMaterial color={trim} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {/* Firstkappe */}
      <mesh position={[0, rise + th / Math.cos(pitch) - 0.02, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, len + 2 * o + 0.04, 20]} />
        <meshStandardMaterial color={modern ? new THREE.Color(color).multiplyScalar(0.75).getStyle() : CLAY.dark} roughness={0.6} />
      </mesh>
      {/* Regenrinnen an der Traufe */}
      {[-1, 1].map((sd) => (
        <mesh key={`r${sd}`} position={[0, rise - (hs + o) * tan - 0.02, sd * (hs + o + 0.05)]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.055, 0.055, len + 2 * o, 16, 1, true, Math.PI, Math.PI]} />
          <meshStandardMaterial color={modern ? '#cfd5da' : CLAY.soft} roughness={0.35} metalness={0.6} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

/** Annäherung an einen Zielwert, unabhängig von der Bildrate (rate = 1/Sekunden) */
const approach = (cur: number, target: number, rate: number, dt: number) => (Math.abs(target - cur) < 0.002 ? target : cur + (target - cur) * (1 - Math.exp(-rate * Math.min(dt, 0.1))))

/**
 * Deckenleuchte eines Raums, gesteuert über den Lichtschalter. level 0 = aus, 1 = volle Helligkeit.
 * Schalten blendet weich: erst glüht die Leuchte auf, dann füllt warmes Licht den Raum, auf dem Boden
 * zeigt ein Lichtschein auch in der Übersicht, wo Licht brennt. Das Licht bleibt eingehängt (Stärke 0),
 * damit Schalten keine Shader neu übersetzt und nicht ruckelt.
 */
function RoomLamp({ room, elevation, height, level, walk }: { room: Room; elevation: number; height: number; level: number; walk: boolean }) {
  // Leuchte sicher im Raum (bei L-förmigen Räumen liegt der Schwerpunkt mitunter in der Wand oder im Nachbarraum)
  const c = labelPoint(room.polygon)
  const b = bounds(room.polygon)!
  // Reichweite nach Raumgröße: das Licht soll den eigenen Raum füllen, aber nicht durch Wände und Decken
  // in Nachbarräume und das Stockwerk darüber scheinen (Punktlichter werfen hier keine Schatten)
  const reach = Math.min(10, Math.max(3.6, Math.hypot(b.max.x - b.min.x, b.max.y - b.min.y) * 0.85))
  const shown = useRef(level)
  const light = useRef<THREE.PointLight>(null)
  const lamp = useRef<THREE.Mesh>(null)
  const lampMat = useRef<THREE.MeshStandardMaterial>(null)
  const pool = useRef<THREE.Mesh>(null)
  const poolMat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((_, dt) => {
    // An geht etwas langsamer (Aufglühen), aus etwas schneller
    shown.current = approach(shown.current, level, level > shown.current ? 3.2 : 5, dt)
    const v = shown.current
    if (light.current) light.current.intensity = 15 * v * v * (3 - 2 * v)
    if (lampMat.current) {
      lampMat.current.emissiveIntensity = 2.2 * Math.min(1, v * 1.6)
      lampMat.current.color.set(v > 0.05 ? '#ffffff' : '#ecebe8')
    }
    if (lamp.current) lamp.current.visible = walk || v > 0.01
    if (poolMat.current) poolMat.current.opacity = (walk ? 0.08 : 0.42) * v
    if (pool.current) pool.current.visible = v > 0.01
  })
  return (
    <group>
      <mesh ref={lamp} position={[c.x, height - 0.03, c.y]}>
        <cylinderGeometry args={[0.18, 0.2, 0.05, 32]} />
        <meshStandardMaterial ref={lampMat} color="#ecebe8" emissive="#ffe6c4" emissiveIntensity={0} roughness={0.6} />
      </mesh>
      <mesh ref={pool} position={[c.x, elevation + 0.02, c.y]} rotation={[-Math.PI / 2, 0, 0]} scale={[(b.max.x - b.min.x) * 0.95, (b.max.y - b.min.y) * 0.95, 1]} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={poolMat} map={glowTexture()} color="#ffad42" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
      <pointLight ref={light} position={[c.x, height - 0.25, c.y]} intensity={0} decay={2} distance={reach} color="#ffe2bd" />
    </group>
  )
}

/** Rollladen außen vor dem Fenster, fährt von oben herunter und folgt der Stellung des Geräts gleitend */
function Shutter({ width, top, height, closure, z, clay }: { width: number; top: number; height: number; closure: number; z: number; clay: boolean }) {
  const tex = useMemo(() => {
    const t = slatTexture().clone()
    t.needsUpdate = true
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  const mesh = useRef<THREE.Mesh>(null)
  const shown = useRef(closure)
  useFrame((_, dt) => {
    shown.current = approach(shown.current, closure, 10, dt)
    const m = mesh.current
    if (!m) return
    const h = Math.max(0.001, height * shown.current)
    m.visible = shown.current > 0.005
    m.scale.set(width, h, 0.014)
    m.position.set(0, top - h / 2, z)
    tex.repeat.set(1, h / SLAT)
  })
  return (
    <mesh ref={mesh} visible={false} castShadow receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      {clay ? <meshStandardMaterial color={CLAY.base} roughness={1} /> : <meshStandardMaterial map={tex} roughness={0.55} metalness={0.15} />}
    </mesh>
  )
}

/** Bild des Fernsehers (beim PC-Bildschirm ein Computer-Desktop): blendet beim Einschalten auf (mit kurzem Aufleuchten), wirft etwas Licht in den Raum */
function TvScreen({ part, on, light: withLight = true, desktop = false }: { part: Part; on: boolean; light?: boolean; desktop?: boolean }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const light = useRef<THREE.PointLight>(null)
  const shown = useRef(on ? 1 : 0)
  useFrame((state, dt) => {
    shown.current = approach(shown.current, on ? 1 : 0, on ? 4 : 9, dt)
    const v = shown.current
    // Beim Einschalten kurz heller (wie ein echter Bildschirm), danach ruhiges, leicht lebendiges Bild
    const flash = on ? Math.max(0, 1 - v) * 1.2 * v : 0
    const life = 0.94 + 0.06 * Math.sin(state.clock.elapsedTime * 1.7)
    if (mat.current) {
      mat.current.opacity = v
      mat.current.color.setScalar(Math.min(1.6, (0.85 + flash) * life))
      // Fernsehbild wandert ganz langsam, damit es lebendig wirkt; der Computer-Desktop steht still
      if (mat.current.map && !desktop) mat.current.map.offset.x = (state.clock.elapsedTime * 0.01) % 1
    }
    if (light.current) light.current.intensity = (desktop ? 0.5 : 1.6) * v
  })
  const w = part.w - 0.03
  const h = part.h - 0.03
  return (
    <group position={[part.x, part.y + part.h / 2, part.z + part.d / 2 + 0.002]}>
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial ref={mat} map={desktop ? desktopTexture() : tvTexture()} transparent opacity={0} toneMapped={false} />
      </mesh>
      {withLight && <pointLight ref={light} position={[0, 0, desktop ? 0.3 : 0.5]} intensity={0} distance={desktop ? 1.8 : 4} decay={2} color="#9cc4ff" />}
    </group>
  )
}

/**
 * Bedienung eines Geräts in 3D wie im Plan: Tippen schaltet (Hauspanel: öffnet die Hauszentrale,
 * Heizung und Klimaanlage: öffnen den Drehregler), Doppeltippen oder langes Drücken öffnet die Optionen.
 * Drehen der Ansicht löst nichts aus.
 */
function useDeviceTap(item: Controllable, ctx: Ctx, panel = false) {
  const down = useRef<{ x: number; y: number } | null>(null)
  const options = () => (panel ? ctx.onHub?.() : ctx.onDeviceOptions?.(ctx.floorId, item.id))
  const tap = () => (panel ? ctx.onHub?.() : tapOpensOptions(item) ? options() : press(item))
  return {
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      if (e.button !== 0) return
      e.stopPropagation()
      down.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }
      pressStart(options)
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      const d = down.current
      if (d && Math.hypot(e.nativeEvent.clientX - d.x, e.nativeEvent.clientY - d.y) > 6) {
        down.current = null
        pressCancel()
      }
    },
    onPointerUp: (e: ThreeEvent<PointerEvent>) => {
      const d = down.current
      down.current = null
      if (!d) return
      e.stopPropagation()
      if (Math.hypot(e.nativeEvent.clientX - d.x, e.nativeEvent.clientY - d.y) > 6) return pressCancel()
      pressEnd(item.id, tap, options)
    },
    onPointerLeave: () => {
      down.current = null
      pressCancel()
    },
    // Der Klick soll nicht zum Raum dahinter durchgehen (Rundgang starten)
    onClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
  }
}

let arrowGeo: { up: THREE.ShapeGeometry; down: THREE.ShapeGeometry } | null = null
/** Kleine Pfeile auf den Rollladentasten */
function arrows() {
  if (arrowGeo) return arrowGeo
  const tri = (dir: 1 | -1) => new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.009, -0.005 * dir), new THREE.Vector2(0.009, -0.005 * dir), new THREE.Vector2(0, 0.007 * dir)]))
  arrowGeo = { up: tri(1), down: tri(-1) }
  return arrowGeo
}

/** Wippe bzw. Taste, die sich gleitend in ihre Stellung neigt (echtes Umkippen beim Schalten) */
function Rocker({ tilt, size, y = 0, f, arrow }: { tilt: number; size: [number, number]; y?: number; f: Finish; arrow?: 'up' | 'down' }) {
  const g = useRef<THREE.Group>(null)
  const shown = useRef(tilt)
  useFrame((_, dt) => {
    shown.current = approach(shown.current, tilt, 22, dt)
    if (g.current) g.current.rotation.x = shown.current
  })
  return (
    <group ref={g} position={[0, y, 0.013]}>
      <RoundedBox args={[size[0], size[1], 0.01]} radius={0.003} smoothness={2} position={[0, 0, 0.004]}>
        <Mat f={f} />
      </RoundedBox>
      {arrow && (
        <mesh geometry={arrows()[arrow]} position={[0, 0, 0.0095]}>
          <meshStandardMaterial color="#6d6a64" roughness={0.6} />
        </mesh>
      )}
    </group>
  )
}

/** Kontrollleuchte im Schalter */
function Led({ y, color, on }: { y: number; color: string; on: boolean }) {
  return (
    <mesh position={[0, y, 0.0125]}>
      <boxGeometry args={[0.012, 0.003, 0.002]} />
      <meshStandardMaterial color="#222" emissive={color} emissiveIntensity={on ? 3 : 0} />
    </mesh>
  )
}

/** Größere, unsichtbare Trefferfläche für Finger */
function HitArea({ w, h }: { w: number; h: number }) {
  return (
    <mesh position={[0, 0, 0.03]}>
      <boxGeometry args={[w, h, 0.06]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

/** Lichtschalter, Rollladenschalter (Tasten mit Pfeilen), Steckdose oder Hauspanel an der Wand */
function SwitchModel({ fx, floor, ctx }: { fx: Fixture; floor: Floor; ctx: Ctx }) {
  const { point, normal } = fixturePose(floor, fx)
  const sel = ctx.selection?.kind === 'fixture' && ctx.selection.id === fx.id
  const st = deviceState(fx)
  const gestures = useDeviceTap(fx, ctx, fx.kind === 'panel')
  const modern = ctx.look === 'modern'
  const plate: Finish = sel ? { color: SELECTED, roughness: 0.4 } : modern ? { color: '#f6f4ef', roughness: 0.35 } : { color: CLAY.soft, roughness: 1 }
  const rocker: Finish = modern ? { color: '#fbfaf7', roughness: 0.3 } : { color: CLAY.soft, roughness: 1 }
  const pos: [number, number, number] = [point.x + normal.x * 0.002, floor.elevation + fx.mountHeight, point.y + normal.y * 0.002]
  const rot: [number, number, number] = [0, Math.atan2(normal.x, normal.y), 0]

  if (fx.kind === 'panel') {
    return (
      <group position={pos} rotation={rot} {...gestures}>
        <RoundedBox args={[0.27, 0.185, 0.014]} radius={0.005} smoothness={3} position={[0, 0, 0.007]} castShadow>
          <Mat f={sel ? { color: SELECTED, roughness: 0.4 } : { color: '#1d1f24', roughness: 0.35, metalness: 0.3 }} />
        </RoundedBox>
        <PanelScreen />
        <HitArea w={0.36} h={0.27} />
      </group>
    )
  }

  if (fx.kind === 'socket') {
    const on = st?.kind === 'outlet' && st.on
    return (
      <group position={pos} rotation={rot} {...gestures}>
        <RoundedBox args={[0.086, 0.086, 0.012]} radius={0.004} smoothness={2} position={[0, 0, 0.006]} castShadow>
          <Mat f={plate} />
        </RoundedBox>
        <mesh position={[0, 0, 0.0125]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.027, 0.027, 0.003, 32]} />
          <meshStandardMaterial color={modern ? '#e8e5df' : CLAY.base} roughness={0.5} />
        </mesh>
        {[-0.01, 0.01].map((x) => (
          <mesh key={x} position={[x, 0, 0.0142]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0028, 0.0028, 0.001, 12]} />
            <meshStandardMaterial color="#2b2a28" roughness={0.8} />
          </mesh>
        ))}
        <Led y={-0.034} color="#3ddc6a" on={on} />
        <HitArea w={0.18} h={0.18} />
      </group>
    )
  }

  if (fx.kind === 'blind') {
    const moving = st?.kind === 'cover' && st.target !== null ? (st.target > st.position ? 'up' : 'down') : null
    // Die gedrückte Taste kippt in Fahrtrichtung und bleibt gedrückt, solange der Rollladen fährt
    return (
      <group position={pos} rotation={rot} {...gestures}>
        <RoundedBox args={[0.1, 0.1, 0.012]} radius={0.004} smoothness={2} position={[0, 0, 0.006]} castShadow>
          <Mat f={plate} />
        </RoundedBox>
        <Rocker tilt={moving === 'up' ? -0.22 : 0} size={[0.064, 0.032]} y={0.018} f={rocker} arrow="up" />
        <Rocker tilt={moving === 'down' ? 0.22 : 0} size={[0.064, 0.032]} y={-0.018} f={rocker} arrow="down" />
        <Led y={-0.042} color="#6fb4ff" on={moving !== null} />
        <HitArea w={0.2} h={0.22} />
      </group>
    )
  }

  if (fx.kind === 'smoke' || fx.kind === 'motion' || fx.kind === 'contact') {
    const alert = isSensor(st) && st.active
    const white: Finish = sel ? plate : modern ? { color: '#f7f6f2', roughness: 0.45 } : { color: CLAY.soft, roughness: 1 }
    return (
      <group position={pos} rotation={rot} {...gestures}>
        {fx.kind === 'smoke' && (
          <>
            {/* Rauchmelder: flache runde Dose mit Lüftungsschlitzen und Kontrollleuchte */}
            <mesh position={[0, 0, 0.017]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.05, 0.052, 0.034, 40]} />
              <Mat f={white} />
            </mesh>
            <mesh position={[0, 0, 0.0345]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.03, 0.002, 8, 32]} />
              <meshStandardMaterial color="#d9d6cf" roughness={0.6} />
            </mesh>
            <mesh position={[0.018, -0.018, 0.035]}>
              <sphereGeometry args={[0.003, 10, 10]} />
              <meshStandardMaterial color="#331111" emissive="#ff2a2a" emissiveIntensity={alert ? 4 : 0.4} />
            </mesh>
          </>
        )}
        {fx.kind === 'motion' && (
          <>
            {/* Bewegungsmelder: kleines Gehäuse mit Linsenkuppel */}
            <RoundedBox args={[0.07, 0.09, 0.04]} radius={0.008} smoothness={2} position={[0, 0, 0.02]} castShadow>
              <Mat f={white} />
            </RoundedBox>
            <mesh position={[0, -0.008, 0.04]}>
              <sphereGeometry args={[0.022, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color={alert ? '#ffcf8a' : '#e9e6e0'} emissive="#ff9a2a" emissiveIntensity={alert ? 0.8 : 0} roughness={0.2} transparent opacity={0.9} />
            </mesh>
          </>
        )}
        {fx.kind === 'contact' && (
          <>
            {/* Fensterkontakt: Sender und Magnet, schmal nebeneinander */}
            <RoundedBox args={[0.022, 0.075, 0.014]} radius={0.003} smoothness={2} position={[-0.016, 0, 0.007]} castShadow>
              <Mat f={white} />
            </RoundedBox>
            <RoundedBox args={[0.012, 0.045, 0.01]} radius={0.002} smoothness={2} position={[0.01, 0, 0.005]}>
              <Mat f={white} />
            </RoundedBox>
            <Led y={0.028} color={alert ? '#ffb020' : '#3ddc6a'} on />
          </>
        )}
        <HitArea w={0.18} h={0.18} />
      </group>
    )
  }

  if (fx.kind === 'heater') {
    return (
      <group position={pos} rotation={rot} {...gestures}>
        <HeaterModel st={isClimate(st) ? st : undefined} sel={sel} modern={modern} />
      </group>
    )
  }

  if (fx.kind === 'ac') {
    return (
      <group position={pos} rotation={rot} {...gestures}>
        <AcModel st={isClimate(st) ? st : undefined} sel={sel} modern={modern} />
      </group>
    )
  }

  const on = st?.kind === 'light' && st.on
  return (
    <group position={pos} rotation={rot} {...gestures}>
      <RoundedBox args={[0.1, 0.1, 0.012]} radius={0.004} smoothness={2} position={[0, 0, 0.006]} castShadow>
        <Mat f={plate} />
      </RoundedBox>
      {/* Wippe: an = oben gedrückt, aus = unten gedrückt */}
      <Rocker tilt={on ? -0.16 : 0.16} size={[0.066, 0.066]} f={rocker} />
      <Led y={-0.042} color="#ffb347" on={on} />
      <HitArea w={0.2} h={0.22} />
    </group>
  )
}

const HEAT_GLOW = new THREE.Color('#ff6a2a')

/** Drehung des Thermostatkopfs bzw. Anzeige je nach Solltemperatur: ganzer Bereich = 3/4 Umdrehung */
const knobAngle = (st: ClimateState | undefined) => {
  if (!st) return 0
  const r = TEMP_RANGE[st.kind]
  return ((st.target - r.min) / (r.max - r.min)) * Math.PI * 1.5
}

/**
 * Heizkörper (Planheizkörper, 80 × 60 cm) mit Thermostatkopf rechts unten.
 * Eingeschaltet glüht die Front sanft warm, der Drehregler dreht sich mit der Solltemperatur.
 */
function HeaterModel({ st, sel, modern }: { st: ClimateState | undefined; sel: boolean; modern: boolean }) {
  const body = useRef<THREE.MeshStandardMaterial>(null)
  const knob = useRef<THREE.Group>(null)
  const warm = useRef(st?.on ? 1 : 0)
  const turn = useRef(knobAngle(st))
  useFrame((_, dt) => {
    warm.current = approach(warm.current, st?.on ? 1 : 0, 2, dt)
    turn.current = approach(turn.current, knobAngle(st), 10, dt)
    if (body.current) {
      body.current.emissive.copy(HEAT_GLOW)
      body.current.emissiveIntensity = 0.22 * warm.current
    }
    if (knob.current) knob.current.rotation.x = turn.current
  })
  const W = 0.8
  const H = 0.6
  const D = 0.07
  const z = 0.045
  const color = sel ? SELECTED : modern ? '#f7f6f2' : CLAY.soft
  return (
    <>
      <RoundedBox args={[W, H, D]} radius={0.01} smoothness={2} position={[0, 0, z + D / 2]} castShadow>
        <meshStandardMaterial ref={body} color={color} roughness={modern ? 0.4 : 1} />
      </RoundedBox>
      {/* Feine Querrillen der Front */}
      {[-0.2, -0.1, 0, 0.1, 0.2].map((y) => (
        <mesh key={y} position={[0, y, z + D + 0.0005]}>
          <planeGeometry args={[W - 0.04, 0.004]} />
          <meshStandardMaterial color={modern ? '#e2dfd8' : CLAY.base} roughness={0.8} />
        </mesh>
      ))}
      {/* Konsolen zur Wand */}
      {[-W / 2 + 0.1, W / 2 - 0.1].map((x) => (
        <mesh key={x} position={[x, H / 2 - 0.08, z / 2]}>
          <boxGeometry args={[0.03, 0.03, z]} />
          <meshStandardMaterial color="#b9b5ad" roughness={0.6} />
        </mesh>
      ))}
      {/* Ventil und Thermostatkopf (Drehregler), seitlich nach rechts */}
      <group position={[W / 2 + 0.02, -H / 2 + 0.07, z + D / 2]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, 0.04, 16]} />
          <meshStandardMaterial color="#c9c5bd" metalness={0.5} roughness={0.35} />
        </mesh>
        <group ref={knob} position={[0.055, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.027, 0.029, 0.065, 24]} />
            <meshStandardMaterial color={sel ? SELECTED : '#fbfaf7'} roughness={0.35} />
          </mesh>
          {/* Markierung, an der man das Drehen sieht */}
          <mesh position={[0, 0.028, 0]}>
            <boxGeometry args={[0.05, 0.004, 0.006]} />
            <meshStandardMaterial color="#e8692c" emissive="#e8692c" emissiveIntensity={st?.on ? 0.8 : 0} />
          </mesh>
        </group>
      </group>
      <group position={[0.06, -0.03, 0]}>
        <HitArea w={W + 0.25} h={H + 0.1} />
      </group>
    </>
  )
}

/**
 * Klimaanlage (Wandgerät, 90 cm breit) knapp unter der Decke. Eingeschaltet öffnet sich die Luftklappe
 * und die Anzeige leuchtet blau.
 */
function AcModel({ st, sel, modern }: { st: ClimateState | undefined; sel: boolean; modern: boolean }) {
  const flap = useRef<THREE.Group>(null)
  const open = useRef(st?.on ? 1 : 0)
  useFrame((_, dt) => {
    open.current = approach(open.current, st?.on ? 1 : 0, 3, dt)
    if (flap.current) flap.current.rotation.x = 0.9 * open.current
  })
  const W = 0.9
  const H = 0.28
  const D = 0.2
  const color = sel ? SELECTED : modern ? '#fbfbf9' : CLAY.soft
  return (
    <>
      <RoundedBox args={[W, H, D]} radius={0.03} smoothness={3} position={[0, 0, D / 2]} castShadow>
        <meshStandardMaterial color={color} roughness={modern ? 0.35 : 1} />
      </RoundedBox>
      {/* Luftauslass unten */}
      <mesh position={[0, -H / 2 + 0.002, D - 0.06]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W - 0.1, 0.06]} />
        <meshStandardMaterial color="#3b3d42" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <group ref={flap} position={[0, -H / 2 + 0.005, D - 0.005]}>
        <mesh position={[0, -0.03, 0]}>
          <boxGeometry args={[W - 0.1, 0.06, 0.006]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
      </group>
      {/* Anzeige mit Kontrollleuchte */}
      <mesh position={[W / 2 - 0.12, -0.03, D + 0.001]}>
        <planeGeometry args={[0.07, 0.025]} />
        <meshStandardMaterial color="#222" emissive="#5ab4ff" emissiveIntensity={st?.on ? 2.2 : 0} />
      </mesh>
      <group position={[0, 0, 0.12]}>
        <HitArea w={W + 0.1} h={H + 0.1} />
      </group>
    </>
  )
}

/** Bildschirm des Hauspanels, leuchtet sanft */
function PanelScreen() {
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((state) => {
    if (mat.current) mat.current.color.setScalar(0.92 + 0.08 * Math.sin(state.clock.elapsedTime * 1.3))
  })
  return (
    <mesh position={[0, 0, 0.0145]}>
      <planeGeometry args={[0.24, 0.16]} />
      <meshBasicMaterial ref={mat} map={panelTexture()} toneMapped={false} />
    </mesh>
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
      {/* Fensterbank innen und außen, 2 mm über der Mauerkrone, damit beide Flächen nicht flackern */}
      {o.sill > 0.05 && <Box size={[o.width + 0.08, 0.025, t + 0.1]} position={[o.offset, y0 - 0.0105, 0]} f={SURFACES.baseboard} />}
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

/** Farbe einer Wandseite: Wandfarbe des Raums dahinter, außen (oder zu einem Außenbereich) die Fassadenfarbe */
function sideColor(ctx: Ctx, probe: Vec2): string {
  const room = ctx.rooms.find((r) => pointInPolygon(probe, r.polygon))
  if (!room || room.outdoor) return ctx.facade
  return room.color ?? SURFACES.wall.color
}

/** Sechs Materialien einer Wandscheibe: Stirnseiten, oben, unten, Vorder- und Rückseite (Box-Reihenfolge +x, -x, +y, -y, +z, -z) */
/** Seitliche Laibung einer Öffnung; dir = 1 zeigt in Wandrichtung (+x), -1 entgegen */
function Reveal({ x, y0, y1, t, dir, color, selected, modern }: { x: number; y0: number; y1: number; t: number; dir: 1 | -1; color: string; selected: boolean; modern: boolean }) {
  return (
    <mesh position={[x, (y0 + y1) / 2, 0]} rotation={[0, (dir * Math.PI) / 2, 0]} receiveShadow>
      <planeGeometry args={[t, y1 - y0]} />
      <meshStandardMaterial color={selected ? SELECTED : modern ? color : CLAY.wall} roughness={modern ? SURFACES.wall.roughness : 1} />
    </mesh>
  )
}

/** Geschossband an der Fassade */
const BAND: Finish = { color: '#f3eee6', roughness: 0.7 }

/** Überlappung von Brüstung und Sturz in die Nachbarstücke in m */
const SEAM = 0.003

function WallMats({ front, back, end, endPlus = end, endMinus = end, hide = [false, false], top, selected, modern }: { front: string; back: string; end: string; endPlus?: string; endMinus?: string; hide?: [boolean, boolean]; top: string; selected: boolean; modern: boolean }) {
  const r = SURFACES.wall.roughness
  // Unterseite (nur an Stürzen über Fenstern und Türen sichtbar) wie die Laibungen, nicht in Fassadenfarbe
  const colors = [endPlus, endMinus, top, end, front, back]
  return (
    <>
      {colors.map((c, i) => (
        // Stirn-, Ober- und Unterseiten etwas nach hinten versetzt (Tiefe): wo sie genau an eine Wandfläche stoßen,
        // gewinnt die Wandfläche, statt dass die Kante als helle Linie durchblitzt
        <meshStandardMaterial key={i} attach={`material-${i}`} color={selected ? SELECTED : modern ? c : CLAY.wall} roughness={modern ? r : 1} polygonOffset={i < 4} polygonOffsetFactor={i < 4 ? 1 : 0} polygonOffsetUnits={i < 4 ? 2 : 0} visible={!(i < 2 && hide[i])} />
      ))}
    </>
  )
}

function WallModel({ wall, openings, elevation, cut, ctx, drop, ext, joined }: { wall: Wall; openings: Opening[]; elevation: number; cut: number; ctx: Ctx; drop: number; ext?: [number, number]; joined?: [boolean, boolean] }) {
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
    // Brüstungen und Stürze greifen 3 mm in die Nachbarstücke, sonst blitzt an der Fuge die helle Laibung als Linie durch
    .map((p) => (p.bottom > 1e-6 || p.top < wall.height - 1e-6 ? { ...p, from: p.from > 1e-6 ? p.from - SEAM : p.from, to: p.to < len - 1e-6 ? p.to + SEAM : p.to } : p))
    // Ecken und Stöße schließen (siehe wallEndExtensions)
    .map((p) => ({ ...p, from: p.from < 1e-6 ? -(ext?.[0] ?? t / 2) : p.from, to: p.to > len - 1e-6 ? len + (ext?.[1] ?? t / 2) : p.to }))
    // Obere Etagen: Wand reicht bis zur Wand darunter (durch die Decke), damit die Fassade durchgeht
    // Im Erdgeschoss 1 cm in den Boden, damit an der Fußbodenkante keine Linie flimmert
    .map((p) => ({ ...p, bottom: p.bottom < 1e-6 ? -(drop || 0.01) : p.bottom }))
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isClick(e) || !ctx.onSelect || ctx.shell) return
    e.stopPropagation()
    ctx.onSelect({ kind: 'wall', id: wall.id })
  }
  // Seitenfarben: +z zeigt im Plan zur Normalen (-u.y, u.x)
  const u = { x: (wall.b.x - wall.a.x) / len, y: (wall.b.y - wall.a.y) / len }
  const mid = { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 }
  const probe = (s: number) => ({ x: mid.x - u.y * s * (t / 2 + 0.25), y: mid.y + u.x * s * (t / 2 + 0.25) })
  const front = sideColor(ctx, probe(1))
  const back = sideColor(ctx, probe(-1))
  // Stirnseiten (Fensterlaibungen, Durchgänge) hell, Mauerkronen überall in Fassadenfarbe, damit sich Wandenden an Ecken nicht unterscheiden
  const end = front === back ? front : SURFACES.wall.color
  // Wandenden an Ecken und Stößen: in Fassadenfarbe, wenn die Wand außen liegt. Die Stirnseite liegt dort genau in der
  // Fassadenebene der anschließenden Wand; eine helle Stirnseite blitzte an den Kanten als feine weiße Linie durch.
  const outside = (s: number) => !ctx.rooms.some((r) => !r.outdoor && pointInPolygon(probe(s), r.polygon))
  const joint = outside(1) && !outside(-1) ? front : outside(-1) && !outside(1) ? back : end
  // Sockelleiste nur auf Innenseiten (außen wäre sie an der Fassade ein heller Streifen, im Obergeschoss mitten in der Wand)
  // außen 2 mm hinter der Fassade, damit beide Flächen nicht in einer Ebene liegen
  const skirtF = outside(1) ? -0.002 : 0.012
  const skirtB = outside(-1) ? -0.002 : 0.012
  const skirt = skirtF + skirtB
  const skirtShift = (skirtF - skirtB) / 2
  return (
    <group position={[wall.a.x, elevation, wall.a.y]} rotation={[0, angle, 0]}>
      {pieces.map((p, i) => (
        <mesh key={i} position={[(p.from + p.to) / 2, (p.bottom + p.top) / 2, 0]} castShadow receiveShadow onClick={onClick}>
          <boxGeometry args={[p.to - p.from, p.top - p.bottom, t]} />
          <WallMats front={front} back={back} end={end} endPlus={p.to > len - 1e-6 ? joint : end} endMinus={p.from < 1e-6 ? joint : end} hide={[p.to > len - 1e-6 ? Boolean(joined?.[1]) : true, p.from < 1e-6 ? Boolean(joined?.[0]) : true]} top={ctx.facade} selected={sel} modern={modern} />
          {!modern && <ClayLines />}
        </mesh>
      ))}
      {modern &&
        pieces
          .filter((p) => p.bottom < 1e-6 && skirt > 0)
          .map((p, i) => <Box key={`b${i}`} size={[p.to - p.from, 0.07, t + skirt]} position={[(p.from + p.to) / 2, 0.035, skirtShift]} f={SURFACES.baseboard} castShadow={false} />)}
      {/* Laibungen: nur so hoch wie die Öffnung (die Stirnseiten der Wandstücke daneben sind ausgeblendet, sonst
          blitzen sie neben Brüstung und Sturz als feine Linie durch) */}
      {openings.map((o) => {
        const y0 = Math.max(0, o.sill)
        const y1 = Math.min(o.sill + o.height, top)
        if (y1 - y0 < 1e-3) return null
        const x1 = o.offset - o.width / 2
        const x2 = o.offset + o.width / 2
        return [
          x1 > 1e-6 && <Reveal key={`r1${o.id}`} x={x1} y0={y0} y1={y1} t={t} dir={1} color={end} selected={sel} modern={modern} />,
          x2 < len - 1e-6 && <Reveal key={`r2${o.id}`} x={x2} y0={y0} y1={y1} t={t} dir={-1} color={end} selected={sel} modern={modern} />,
        ]
      })}
      {/* Geschossband außen an der Fuge zur Etage darunter (deckt die Stoßkante beider Fassaden ab) */}
      {modern &&
        drop > 0 &&
        ([1, -1] as const)
          .filter((sd) => outside(sd))
          .flatMap((sd) =>
            pieces
              .filter((p) => p.bottom < 1e-6)
              .map((p, i) => <Box key={`g${sd}${i}`} size={[p.to - p.from, 0.08, 0.026]} position={[(p.from + p.to) / 2, -drop, sd * (t / 2 + 0.008)]} f={BAND} castShadow={false} />),
          )}
      {openings.map((o) => {
        // Fenster mit Rollladen bleiben eingehängt, damit auch das Hochfahren bis ganz offen gleitet
        if (o.kind !== 'window' || !ctx.shutters.has(o.id) || o.sill >= top) return null
        const c = ctx.shutters.get(o.id) ?? 0
        // Außenseite: die Seite ohne Innenraum; liegen auf beiden Seiten Innenräume, die Gegenseite der Normalen
        const at = { x: wall.a.x + u.x * o.offset, y: wall.a.y + u.y * o.offset }
        const probe = { x: at.x - u.y * (t / 2 + 0.25), y: at.y + u.x * (t / 2 + 0.25) }
        const inner = ctx.rooms.some((r) => !r.outdoor && pointInPolygon(probe, r.polygon))
        const h = Math.min(o.height, top - o.sill)
        return (
          <group key={`s${o.id}`} position={[o.offset, 0, 0]}>
            <Shutter width={o.width - 0.01} top={o.sill + h} height={h} closure={c} z={(inner ? -1 : 1) * (t / 2 - 0.012)} clay={!modern} />
          </group>
        )
      })}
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

/** Faltenwurf eines Vorhangschals: senkrechte Wellen, unten etwas weiter als oben, Stoff mit leichtem Glanz an den Falten */
function Drape({ part, f, selected }: { part: Part; f: Finish; selected: boolean }) {
  const geo = useMemo(() => {
    const folds = Math.max(3, Math.round(part.w / 0.11))
    const g = new THREE.PlaneGeometry(part.w, part.h, folds * 8, 12)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      // 0 oben, 1 unten: unten fallen die Falten etwas tiefer aus
      const down = 0.5 - y / part.h
      const amp = 0.018 + 0.012 * down
      pos.setZ(i, Math.sin(((x + part.w / 2) / part.w) * folds * Math.PI * 2) * amp)
    }
    g.computeVertexNormals()
    return g
  }, [part.w, part.h])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position={[part.x, part.y + part.h / 2, part.z]} castShadow receiveShadow>
      <meshPhysicalMaterial color={selected ? SELECTED : f.color} roughness={0.95} sheen={1} sheenRoughness={0.7} sheenColor="#ffffff" side={THREE.DoubleSide} />
    </mesh>
  )
}

/** Fase an allen Kastenteilen: Kanten fangen Licht und wirken weich statt messerscharf */
const BEVEL = 0.012
const LAMPS = new Set(['lamp', 'pendant', 'bedside-lamp', 'desk-lamp', 'garden-lamp', 'string-lights', 'pool'])
/** Außenleuchten werfen kein eigenes Licht (zu viele Lichtquellen kosten auf iPhone und iPad zu viel), sie leuchten nur */
const NO_LAMP_LIGHT = new Set(['garden-lamp'])

function PartMesh({ part, shape, index, selected, modern, glow }: { part: Part; shape: string; index: number; selected: boolean; modern: boolean; glow: number }) {
  const f: Finish = modern ? finishFor(shape, part.tone, index) : { color: part.tone === 'soft' || part.tone === 'light' ? CLAY.soft : part.tone === 'dark' ? CLAY.dark : CLAY.base, roughness: 1 }
  const y = part.y + part.h / 2
  const cast = part.tone !== 'glass' && !(shape === 'rug')
  // Vorhangschals als fallender Stoff mit Falten statt als glatte Platte
  if (shape === 'curtain' && modern && part.tone === 'soft' && part.kind === 'box') return <Drape part={part} f={f} selected={selected} />
  // Tierbild: gezeichnetes Motiv auf der Bildfläche (vorne), Rahmen bleibt aus den Teilen
  const art = modern && part.tone === 'accent' && isAnimalArt(shape) ? animalTexture(shape) : null
  if (art)
    return (
      <mesh position={[part.x, y, part.z]} receiveShadow>
        <boxGeometry args={[part.w, part.h, part.d]} />
        <meshStandardMaterial map={art} color={selected ? SELECTED : '#ffffff'} roughness={0.75} />
      </mesh>
    )
  const min = Math.min(part.w, part.h, part.d)
  if (part.kind === 'box' && modern && min > 0.018) {
    const r = f.rounded && min > 0.04 ? Math.min(0.045, min / 3) : Math.min(BEVEL, min / 3)
    return (
      <RoundedBox args={[part.w, part.h, part.d]} radius={r} smoothness={f.rounded ? 3 : 2} position={[part.x, y, part.z]} castShadow={cast} receiveShadow>
        <Mat f={f} selected={selected} glow={glow} />
      </RoundedBox>
    )
  }
  return (
    <mesh position={[part.x, y, part.z]} castShadow={cast} receiveShadow scale={part.kind === 'box' ? 1 : [part.w, part.h, part.d]}>
      {part.kind === 'box' && <boxGeometry args={[part.w, part.h, part.d]} />}
      {part.kind === 'cyl' && <cylinderGeometry args={[0.5, 0.5, 1, 40]} />}
      {/* Lampenschirm: oben schmaler als unten, innen sichtbar */}
      {part.kind === 'shade' && <cylinderGeometry args={[0.36, 0.5, 1, 40, 1, true]} />}
      {part.kind === 'ball' && <icosahedronGeometry args={[0.5, 3]} />}
      <Mat f={f} selected={selected} glow={glow} side={part.kind === 'shade' ? THREE.DoubleSide : undefined} />
      {!modern && part.kind === 'box' && <ClayLines />}
    </mesh>
  )
}

/** Warmes Licht einer Steh-, Tisch- oder Pendelleuchte; bleibt eingehängt (Stärke 0), damit Schalten nicht ruckelt */
function LampLight({ part, glow }: { part: Part; glow: number }) {
  const light = useRef<THREE.PointLight>(null)
  const shown = useRef(glow)
  useFrame((_, dt) => {
    shown.current = approach(shown.current, glow, glow > shown.current ? 3.2 : 5, dt)
    if (light.current) light.current.intensity = 2.2 * shown.current
  })
  return <pointLight ref={light} position={[part.x, part.y + part.h * 0.4, part.z]} intensity={0} distance={3.2} decay={2} color="#ffd29a" />
}

function FurnitureModel({ item, elevation, ctx, glow = 0, floor }: { item: Furniture; elevation: number; ctx: Ctx; glow?: number; floor: Floor }) {
  const Custom = CUSTOM_MODELS[item.shape]
  const parts = useMemo(() => (Custom ? [] : furnitureParts(item.shape, item.size)), [Custom, item.shape, item.size])
  const sel = ctx.selection?.kind === 'furniture' && ctx.selection.id === item.id
  const st = item.device ? deviceState(item) : undefined
  // Bildschirm = größte dunkle Fläche des Fernsehers
  const screen = st?.kind === 'media' ? parts.filter((p) => p.tone === 'dark' && p.kind === 'box').sort((a, b) => b.w * b.h - a.w * a.h)[0] : undefined
  const gestures = useDeviceTap(item, ctx)
  // Fernseher wie ein Schalter bedienen, andere Möbel antippen wählt sie aus
  const events = ctx.shell
    ? {}
    : item.shape === 'dog' && ctx.onPet
    ? {
        onClick: (e: ThreeEvent<MouseEvent>) => {
          if (!isClick(e)) return
          e.stopPropagation()
          ctx.onPet?.(item.id)
        },
      }
    : st
    ? gestures
    : {
        onClick: (e: ThreeEvent<MouseEvent>) => {
          if (!isClick(e) || !ctx.onSelect) return
          e.stopPropagation()
          ctx.onSelect({ kind: 'furniture', id: item.id })
        },
      }
  return (
    <group position={[item.position.x, elevation, item.position.y]} rotation={[0, (-item.rotation * Math.PI) / 180, 0]} {...events}>
      {Custom && <Custom item={item} modern={ctx.look === 'modern'} selected={sel} glow={glow} state={st} floor={floor} />}
      {parts.map((p, i) => (
        <PartMesh key={i} part={p} shape={item.shape} index={i} selected={sel} modern={ctx.look === 'modern'} glow={glow} />
      ))}
      {ctx.look === 'modern' && !ctx.shell && !NO_LAMP_LIGHT.has(item.shape) && parts.filter((p) => p.tone === 'light').map((p, i) => <LampLight key={`ll${i}`} part={p} glow={glow} />)}
      {screen && st?.kind === 'media' && <TvScreen part={screen} on={st.on} light={!ctx.shell} desktop={item.shape === 'monitor'} />}
    </group>
  )
}

export function FloorModel({
  floor,
  below,
  look,
  selection,
  low,
  walk,
  shell,
  lights,
  shutters,
  ...events
}: {
  floor: Floor
  /** Etage darunter: ihre Treppen schneiden Löcher in diesen Boden, Wände reichen bis zu ihr hinunter */
  below?: Floor
  look: Look3d
  selection: Selection | null
  /** Wände auf Brüstungshöhe schneiden (Puppenhaus) */
  low: boolean
  /** Rundgang: Decken und Deckenleuchten */
  walk: boolean
  /**
   * Im Rundgang andere Etagen als Kulisse (Blick aus dem Fenster und durch das Treppenauge):
   * darunter ohne Decken, beide ohne Leuchten, Schalter und Bedienung
   */
  shell?: 'above' | 'below'
  /** Helligkeit je Raum aus den Lichtschaltern (0 bis 1) */
  lights: Map<string, number>
  shutters: Map<string, number>
} & BuildingEvents) {
  const ctx: Ctx = { floorId: floor.id, look, selection, rooms: floor.rooms, shutters, facade: floor.facade ?? SURFACES.wall.color, shell: Boolean(shell), ...events }
  // Räume mit Lichtschalter haben eine steuerbare Leuchte; ohne Schalter brennt im Rundgang wie bisher ein Grundlicht
  const switched = new Set(floor.fixtures.flatMap((f) => (f.kind === 'switch' && f.roomId ? [f.roomId] : [])))
  const wallH = floor.walls.length ? Math.min(...floor.walls.map((w) => w.height)) : 2.5
  const heights = useMemo(() => new Map(floor.rooms.map((r) => [r.id, roomHeight(floor, r, wallH)])), [floor, wallH])
  const modern = look === 'modern'
  // Leuchten (Steh-, Tisch-, Pendelleuchte, Gartenleuchten) folgen dem Licht ihres Raums; ohne Schalter brennen sie nur im Rundgang
  const lampLevel = (f: Furniture) => {
    if (!LAMPS.has(f.shape)) return 0
    const room = floor.rooms.find((r) => pointInPolygon(f.position, r.polygon))
    if (!room) return 0
    return switched.has(room.id) ? (lights.get(room.id) ?? 0) : walk && !room.outdoor ? 1 : 0
  }
  const drop = below ? SLAB : 0
  const ends = useMemo(() => wallEndExtensions(floor.walls), [floor.walls])
  const joints = useMemo(() => wallEndJoined(floor.walls), [floor.walls])
  const indoor = floor.rooms.filter((r) => !r.outdoor)
  const wallT = (room: Room) => {
    const n = room.polygon.length
    const ts = floor.walls.filter((w) => room.polygon.some((p, i) => distToSegment({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, p, room.polygon[(i + 1) % n]) < 0.05)).map((w) => w.thickness)
    return ts.length ? Math.max(...ts) : 0.2
  }
  return (
    <group>
      {floor.rooms.map((r) => (
        <RoomFloor key={r.id} room={r} elevation={floor.elevation} ctx={ctx} walk={walk} holes={floorHoles(floor, r, below)} />
      ))}
      {floor.walls.map((w) => (
        <WallModel key={w.id} wall={w} openings={floor.openings.filter((o) => o.wallId === w.id)} elevation={floor.elevation} cut={low ? LOW_WALL : Infinity} ctx={ctx} drop={drop} ext={ends.get(w.id)} joined={joints.get(w.id)} />
      ))}
      {floor.furniture
        .filter((f) => !low || furnitureParts(f.shape, f.size).some((p) => p.y < LOW_WALL))
        .map((f) => (
          <FurnitureModel key={f.id} item={f} elevation={floor.elevation} ctx={ctx} glow={lampLevel(f)} floor={floor} />
        ))}
      {walk &&
        shell !== 'below' &&
        indoor.map((r) => <Ceiling key={r.id} room={r} height={floor.elevation + (heights.get(r.id) ?? wallH)} holes={ceilingHoles(floor, r)} stars={r.ceiling === 'stars'} />)}
      {!low &&
        indoor
          .filter((r) => r.roof)
          .map((r) => (
            <GableRoof key={`roof${r.id}`} room={r} base={floor.elevation + (heights.get(r.id) ?? wallH)} wallT={wallT(r)} color={r.roof!.color} facade={ctx.facade} modern={modern} />
          ))}
      {!shell &&
        indoor
          .filter((r) => walk || switched.has(r.id))
          .map((r) => (
            <RoomLamp key={`l${r.id}`} room={r} elevation={floor.elevation} height={floor.elevation + (heights.get(r.id) ?? wallH)} level={switched.has(r.id) ? (lights.get(r.id) ?? 0) : 1} walk={walk} />
          ))}
      {!shell &&
        floor.fixtures
          .filter((f) => isSwitch(f) && (!low || f.mountHeight < LOW_WALL))
          .map((f) => (
            <SwitchModel key={f.id} fx={f} floor={floor} ctx={ctx} />
          ))}
    </group>
  )
}
