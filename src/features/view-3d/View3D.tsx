import { Environment, Lightformer, OrbitControls, PerformanceMonitor, Sky } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { bounds, labelPoint } from '../../core/geometry'
import type { Floor, Home, Room, Vec2 } from '../../core/model'
import { findRoute, keepWalkable, viewSpot, panelInReach, panelSpots, roomAt, solidSegments, spawnPoint, type PanelSpot, type Segment } from '../../core/walk'
import { isStairs } from '../../core/catalog'
import { floorBelow, stairOutline, sunkenOutlines } from '../../core/structures'
import { endIsHere, pathAt, walkLinks, type WalkLink } from '../../core/climb'
import { useStore } from '../../app/store'
import { control, deviceState, useDeviceVersion } from '../../app/devices'
import { roomLighting, shutterClosure } from '../../core/devices'
import { atHour, daylightAt, formatHour, STANDARD_DAYLIGHT, type Daylight } from '../../core/daylight'
import { exportAr } from './ar'
import { FloorModel } from './Building'
import { SURFACES } from './materials'
import { EYE, WalkControls, type FloorChange, type Pose } from './WalkControls'
import { Icon } from '../../app/icons'
import { WalkInput } from './walkInput'
import { LabelLayer } from './labelLayer'
import { DogMenu } from './DogMenu'

/**
 * 3D-Ansicht mit zwei Modi:
 * - Übersicht: das Haus von oben wie ein Modell, Räume antippen führt hinein.
 * - Rundgang: auf Augenhöhe im Raum stehen und sich umschauen, mit Mini-Karte.
 */

function frame(floors: Floor[], house: boolean) {
  const pts = floors.flatMap((f) => [...f.walls.flatMap((w) => [w.a, w.b]), ...f.rooms.flatMap((r) => r.polygon)])
  const b = bounds(pts) ?? { min: { x: 0, y: 0 }, max: { x: 6, y: 5 } }
  const lo = Math.min(...floors.map((f) => f.elevation))
  const hi = Math.max(...floors.map((f) => f.elevation)) + 2.5
  const span = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, house ? hi - lo : 0, 3)
  return {
    target: new THREE.Vector3((b.min.x + b.max.x) / 2, house ? (lo + hi) / 2 : lo, (b.min.y + b.max.y) / 2),
    radius: span,
    b,
  }
}

/** Nächste sichtbare Entfernung; die Figur hält 22 cm Abstand zu Wänden, 10 cm schneidet also nichts ab */
export const NEAR = 0.1

function CameraRig({ target, radius }: { target: THREE.Vector3; radius: number }) {
  const get = useThree((s) => s.get)
  const ready = useThree((s) => Boolean(s.controls))
  useEffect(() => {
    const { camera } = get()
    const controls = get().controls as {
      target: THREE.Vector3
      update: () => void
    } | null
    const dir = new THREE.Vector3(0.45, 1.15, 0.85).normalize()
    camera.position.copy(target).addScaledVector(dir, radius * 1.25 + 2)
    // Tiefenbereich eng halten: je größer near und je kleiner far, desto genauer die Tiefe und desto weniger Flackern
    camera.near = NEAR
    camera.far = radius * 8 + 60
    camera.updateProjectionMatrix()
    if (controls) {
      controls.target.copy(target)
      controls.update()
    }
  }, [get, ready, target, radius])
  return null
}

/**
 * Sonne und Himmelslicht. Der Schattenbereich der Sonne umfasst immer das ganze Grundstück (alle Etagen, Garten,
 * Pool), damit auch im Rundgang Bäume, Schirme und das Obergeschoss Schatten werfen. sharp = feinere Schattenkarte
 * auf Geräten mit Maus (Laptop), auf Touch-Geräten reicht die kleinere.
 */
function Lights({ center, radius, modern, walking, day, sharp, outside }: { center: THREE.Vector3; radius: number; modern: boolean; walking: boolean; day: Daylight; sharp: boolean; outside: boolean }) {
  // Sonne nach dem Sonnenstand der gewählten Uhrzeit; darunter bleibt sie knapp über dem Horizont, ist dann aber aus
  const dist = radius * 1.4 + 10
  const up = Math.max(day.dir.y, 0.08)
  const sun: [number, number, number] = [center.x + day.dir.x * dist, center.y + up * dist, center.z + day.dir.z * dist]
  const r = radius * 0.75 + 3
  const sunColor = new THREE.Color(modern ? '#fff6ea' : '#ffffff').lerp(new THREE.Color('#ffa25e'), day.warm * 0.6)
  const sky = day.sky
  return (
    <>
      {/* Innen fehlt der Himmel über einem, daher drinnen mehr Grundhelligkeit (wie Licht, das von Wänden zurückgeworfen wird) */}
      {/* Draußen (Übersicht, Garten, Dachterrasse) weniger Himmels-Grundlicht und dafür mehr Sonne: so werden Schatten
          von Haus, Bäumen und Möbeln deutlich sichtbar, ohne dass das Bild dunkler wird */}
      <hemisphereLight args={[modern ? '#fdfbf7' : '#fffaf3', modern ? '#d6ccbb' : '#b9ad9c', (modern ? (walking && !outside ? 1.1 : 0.62) : 1.15) * sky]} />
      {(!modern || walking) && <ambientLight intensity={(walking ? 0.3 : 0.25) * Math.max(sky, 0.35)} color={sky < 0.4 ? '#aab8d6' : '#fbf8f3'} />}
      <directionalLight
        castShadow={day.sun > 0.01}
        position={sun}
        intensity={(modern ? (outside ? 3.2 : 3) : 1.5) * day.sun}
        color={sunColor}
        shadow-mapSize={sharp ? [4096, 4096] : [2048, 2048]}
        // Weiche Schattenränder (PCF mit Radius): Sonne wirft keine harten Kanten
        shadow-radius={modern ? 2.5 : 1.5}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
        shadow-camera-left={-r}
        shadow-camera-right={r}
        shadow-camera-top={r}
        shadow-camera-bottom={-r}
        shadow-camera-far={dist * 2 + r * 2}
        target-position={[center.x, 0, center.z]}
      />
    </>
  )
}

/** Spiegelungen und Umgebungslicht folgen der Tageszeit */
function EnvironmentLevel({ level }: { level: number }) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    get().scene.environmentIntensity = level
  }, [get, level])
  return null
}

/** Runde Bodenfläche mit Aussparungen (Pool, Teich), damit man ins Becken hineinsieht */
function GroundDisc({ x, z, r, y, holes, color, segments = 64 }: { x: number; z: number; r: number; y: number; holes: Vec2[][]; color: string; segments?: number }) {
  const key = JSON.stringify(holes)
  const geo = useMemo(() => {
    const shape = new THREE.Shape()
    shape.absarc(x, -z, r, 0, Math.PI * 2, false)
    for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, -p.y))))
    return new THREE.ShapeGeometry(shape, segments)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, z, r, key, segments])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow>
      <meshStandardMaterial color={color} roughness={1} />
    </mesh>
  )
}

/** Garten vor den Fenstern im Rundgang: Rasen, Hecke und ein paar Bäume, fest verteilt um das Haus */
function Garden({ center, radius, elevation, night, holes, yard }: { center: THREE.Vector3; radius: number; elevation: number; night: boolean; holes: Vec2[][]; yard: boolean }) {
  const trees = useMemo(() => {
    const list: { x: number; z: number; s: number }[] = []
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.17
      const d = radius + 4 + ((i * 37) % 7)
      list.push({ x: center.x + Math.cos(a) * d, z: center.z + Math.sin(a) * d, s: 0.8 + ((i * 53) % 5) * 0.12 })
    }
    return list
  }, [center, radius])
  const grass = night ? '#2c3a2a' : '#7f9f62'
  const leaf = night ? '#22301f' : '#4f7a3d'
  return (
    <group position={[0, elevation, 0]}>
      <GroundDisc x={center.x} z={center.z} r={radius * 4 + 40} y={-0.09} holes={holes} color={grass} segments={48} />
      {/* Terrasse aus hellem Stein direkt am Haus, damit die Wände nicht im Rasen stehen (nur ohne eigenen Außenbereich) */}
      {!yard && <GroundDisc x={center.x} z={center.z} r={radius + 1.2} y={-0.085} holes={holes} color={night ? '#5d5a55' : '#cfc8bb'} segments={48} />}
      {trees.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]} scale={t.s}>
          <mesh position={[0, 0.9, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.16, 1.8, 8]} />
            <meshStandardMaterial color="#6b5440" roughness={1} />
          </mesh>
          <mesh position={[0, 2.6, 0]} castShadow>
            <icosahedronGeometry args={[1.3, 1]} />
            <meshStandardMaterial color={leaf} roughness={0.95} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Lichtumgebung für Spiegelungen, komplett lokal erzeugt (keine Downloads) */
function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1}>
      <Lightformer intensity={2} form="rect" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color="#fff8ee" />
      <Lightformer intensity={1.2} form="rect" position={[-8, 3, 0]} rotation-y={Math.PI / 2} scale={[10, 4, 1]} color="#eaf2ff" />
      <Lightformer intensity={1.2} form="rect" position={[8, 3, 0]} rotation-y={-Math.PI / 2} scale={[10, 4, 1]} color="#fff1dc" />
      <Lightformer intensity={0.6} form="ring" position={[0, 2, -8]} scale={4} color="#ffffff" />
    </Environment>
  )
}

function Minimap({ floor, pose, roomId, onRoom, panels, onPanel }: { floor: Floor; pose: Pose | null; roomId: string | undefined; onRoom: (r: Room) => void; panels: PanelSpot[]; onPanel: (p: PanelSpot) => void }) {
  const b = bounds([...floor.walls.flatMap((w) => [w.a, w.b]), ...floor.rooms.flatMap((r) => r.polygon)])
  if (!b) return null
  const pad = 0.5
  const vb = `${b.min.x - pad} ${b.min.y - pad} ${b.max.x - b.min.x + 2 * pad} ${b.max.y - b.min.y + 2 * pad}`
  const cone = (() => {
    if (!pose) return ''
    const { x, y } = pose.pos
    const a = 0.55
    const l = 1.6
    const p1 = {
      x: x + Math.sin(pose.heading - a) * l,
      y: y + Math.cos(pose.heading - a) * l,
    }
    const p2 = {
      x: x + Math.sin(pose.heading + a) * l,
      y: y + Math.cos(pose.heading + a) * l,
    }
    return `M ${x} ${y} L ${p1.x} ${p1.y} L ${p2.x} ${p2.y} Z`
  })()
  return (
    <svg className="minimap" viewBox={vb} aria-label="Mini-Karte, Raum antippen zum Hineingehen">
      {floor.rooms.map((r) => (
        <polygon key={r.id} className={r.id === roomId ? 'mm-room on' : 'mm-room'} points={r.polygon.map((p) => `${p.x},${p.y}`).join(' ')} onClick={() => onRoom(r)}>
          <title>{r.name}</title>
        </polygon>
      ))}
      {floor.walls.map((w) => (
        <line key={w.id} className="mm-wall" x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} strokeWidth={Math.max(0.12, w.thickness)} />
      ))}
      {panels.map((p) => (
        <g key={p.id} className="mm-panel" role="button" aria-label="Zum Hauspanel gehen" onClick={() => onPanel(p)}>
          <title>Hauspanel: hingehen</title>
          {/* Große, unsichtbare Trefferfläche für Finger */}
          <circle cx={p.point.x} cy={p.point.y} r={0.45} className="mm-panel-hit" />
          <rect x={p.point.x - 0.2} y={p.point.y - 0.14} width={0.4} height={0.28} rx={0.05} />
        </g>
      ))}
      {pose && (
        <>
          <path className="mm-cone" d={cone} />
          <circle className="mm-me" cx={pose.pos.x} cy={pose.pos.y} r={0.22} />
        </>
      )}
    </svg>
  )
}

/** Schiebt die Raumbeschriftungen pro Bild an ihre Bildschirmposition */
function LabelPlacer({ layer }: { layer: LabelLayer }) {
  useFrame(({ camera, size }) => layer.place(camera, size.width, size.height))
  return null
}

/** Virtueller Joystick für iPhone und iPad */
function Joystick({ input }: { input: WalkInput }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const base = useRef<HTMLDivElement>(null)
  const R = 46
  const update = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect()
    let dx = e.clientX - (r.left + r.width / 2)
    let dy = e.clientY - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy)
    if (d > R) {
      dx = (dx / d) * R
      dy = (dy / d) * R
    }
    setKnob({ x: dx, y: dy })
    input.setStick(dx / R, -dy / R)
  }
  const reset = () => {
    setKnob({ x: 0, y: 0 })
    input.setStick(0, 0)
  }
  return (
    <div
      ref={base}
      className="joystick"
      role="group"
      aria-label="Laufen"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        update(e)
      }}
      onPointerMove={(e) => e.buttons && update(e)}
      onPointerUp={reset}
      onPointerCancel={reset}
    >
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}

export default function View3D({ home, floorId }: { home: Home; floorId: string }) {
  const scope = useStore((s) => s.scope3d)
  const setScope = useStore((s) => s.setScope3d)
  const low = useStore((s) => s.lowWalls)
  const toggleLow = useStore((s) => s.toggleLowWalls)
  const look = useStore((s) => s.look3d)
  const setLook = useStore((s) => s.setLook3d)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)
  const openDeviceSheet = useStore((s) => s.openDeviceSheet)
  const setHubOpen = useStore((s) => s.setHubOpen)
  const walkRoomId = useStore((s) => s.walkRoomId)
  const enterRoom = useStore((s) => s.enterRoom)
  const leaveWalk = useStore((s) => s.leaveWalk)
  const setFloor = useStore((s) => s.setFloor)
  const modern = look === 'modern'
  // Tageszeit: null = gewohnte Darstellung (Tageslicht), sonst Sonnenstand zur gewählten Stunde von heute
  const [hour, setHour] = useState<number | null>(null)
  const [clock] = useState(() => new Date())
  const day = useMemo(() => (hour === null ? STANDARD_DAYLIGHT : daylightAt(atHour(hour, clock))), [hour, clock])
  const shownHour = hour ?? 12
  const building = useRef<THREE.Group>(null)
  const [arBusy, setArBusy] = useState(false)
  const [arNote, setArNote] = useState('')
  const startAr = async () => {
    if (!building.current || arBusy) return
    setArBusy(true)
    try {
      setArNote(await exportAr(building.current, home.name))
    } catch {
      setArNote('Das 3D-Modell ließ sich nicht erstellen.')
    } finally {
      setArBusy(false)
    }
  }
  // Licht und Rollläden folgen dem Gerätezustand
  const deviceVersion = useDeviceVersion()

  const current = home.floors.find((f) => f.id === floorId) ?? home.floors[0]
  const walkRoom = walkRoomId ? current.rooms.find((r) => r.id === walkRoomId) : undefined
  const walking = Boolean(walkRoom)
  // Im Rundgang sind die anderen Etagen Kulisse (Blick aus dem Fenster, Garten, durch das Treppenauge)
  const floors = walking ? home.floors : scope === 'floor' ? [current] : home.floors
  const ground = useMemo(() => [...home.floors].sort((a, b) => a.level - b.level)[0], [home.floors])
  const groundHoles = useMemo(() => sunkenOutlines(ground), [ground])
  const yard = ground.rooms.some((r) => r.outdoor)
  // Hindernisse im Rundgang: Wände, Becken, Treppen und Treppenöffnungen (von unten kommende Treppen)
  const segments = useMemo(() => {
    const segs: Segment[] = [...solidSegments(current)]
    const ring = (poly: Vec2[]) => poly.forEach((a, i) => segs.push({ a, b: poly[(i + 1) % poly.length], r: 0.05 }))
    sunkenOutlines(current).forEach(ring)
    current.furniture.filter((f) => isStairs(f.shape)).forEach((f) => ring(stairOutline(f)))
    floorBelow(home, current)
      ?.furniture.filter((f) => isStairs(f.shape))
      .forEach((f) => ring(stairOutline(f)))
    return segs
  }, [current, home])
  const area = useMemo(() => (before: Vec2, after: Vec2) => keepWalkable(current, before, after), [current])
  const devices = useMemo(
    () => new Map(floors.map((f) => [f.id, { lights: roomLighting(f, deviceState), shutters: shutterClosure(f, deviceState) }])),
    // deviceVersion ändert sich mit jedem Schalten
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floors, deviceVersion],
  )
  const currentLights = devices.get(current.id)?.lights ?? new Map<string, number>()
  // Ankunft über eine Treppe: dort weiterlaufen statt an der Tür des Raums
  const [arrival, setArrival] = useState<FloorChange | null>(null)
  // Startpunkt nur beim Betreten berechnen, nicht bei jeder Änderung im Raum
  const start = useMemo(
    () => (walkRoom ? (arrival && arrival.floorId === current.id ? { pos: arrival.pos, heading: arrival.heading, pitch: arrival.pitch } : spawnPoint(walkRoom, current)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [walkRoomId, current.id],
  )
  const [pose, setPose] = useState<Pose | null>(null)
  const [input] = useState(() => new WalkInput())
  const [labelLayer] = useState(() => new LabelLayer())
  // Auflösung passt sich der Leistung an: ruckelt es (z. B. Retina-Laptop im Akkubetrieb), wird sie gesenkt
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, 1.75))
  const labelRooms = useMemo(() => (walking ? [] : current.rooms), [walking, current.rooms])
  useEffect(() => {
    labelLayer.setItems(
      labelRooms.map((r) => {
        const c = labelPoint(r.polygon)
        return { id: r.id, x: c.x, y: current.elevation + 0.1, z: c.y }
      }),
    )
  }, [labelLayer, labelRooms, current.elevation])
  // Aus der Übersicht fliegt die Kamera hinein, von Raum zu Raum wird kurz überblendet
  const [flyIn, setFlyIn] = useState(true)
  // Während des Hineinflugs bleiben höhere Etagen verborgen, sonst fliegt die Kamera sichtbar durch Dach und Decken
  const [flying, setFlying] = useState(true)
  const here = pose && walking ? roomAt(current, pose.pos) : walkRoom
  // Draußen: Übersicht von oben oder im Rundgang in einem Außenraum (Garten, Terrasse, Dachgarten)
  const outside = !walking || Boolean(here?.outdoor)
  // Hauspanels: im Rundgang hingehen und dort die Hauszentrale öffnen
  const panels = useMemo(() => panelSpots(current), [current])
  const nearPanel = walking && pose ? panelInReach(current, pose.pos) : undefined
  // Treppen und Poolstufen, die man von hier aus gehen kann
  const { links, basins } = useMemo(() => walkLinks(home, current), [home, current])
  // Pool mit geschlossener Abdeckung kann man nicht betreten
  const blocked = useMemo(
    () =>
      new Set(
        links
          .filter((l) => {
            if (l.kind !== 'pool') return false
            const pool = current.furniture.find((f) => f.id === l.itemId)
            const st = pool && deviceState(pool)
            return st?.kind === 'cover' && (st.target ?? st.position) < 95
          })
          .map((l) => l.id),
      ),
    // deviceVersion ändert sich mit jedem Schalten
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [links, current, deviceVersion],
  )
  // Nächster Weg in Reichweite: Einstieg, der dort liegt, wo man gerade steht (Etage oder Becken)
  const nearWay = useMemo(() => {
    if (!walking || !pose || nearPanel || pose.mode === 'path') return undefined
    const basinId = pose.mode === 'basin' ? (pose.basinId ?? null) : null
    let best: { link: WalkLink; fromEnd: boolean; entry: Vec2; d: number } | undefined
    for (const link of links)
      for (const fromEnd of [false, true]) {
        if (!endIsHere(fromEnd ? link.end : link.start, current.id, basinId)) continue
        const entry = pathAt(link, fromEnd ? link.length : 0).pos
        const d = Math.hypot(entry.x - pose.pos.x, entry.y - pose.pos.y)
        // Im Becken überall, sonst im selben Raum bis 3,5 m: man läuft dann selbst zum Einstieg
        const near = basinId ? true : d <= 3.5 && roomAt(current, entry)?.id === roomAt(current, pose.pos)?.id
        if (near && (!best || d < best.d)) best = { link, fromEnd, entry, d }
      }
    return best
  }, [walking, pose, nearPanel, links, current])
  // Hund in der Nähe (selber Raum, bis 3 m): Knopf fürs Hundemenü
  const [dogMenu, setDogMenu] = useState<string | null>(null)
  const nearDog = useMemo(() => {
    if (!walking || !pose || pose.mode !== 'floor') return undefined
    const here = roomAt(current, pose.pos)?.id
    let best: { id: string; d: number } | undefined
    for (const f of current.furniture) {
      if (f.shape !== 'dog') continue
      const d = Math.hypot(f.position.x - pose.pos.x, f.position.y - pose.pos.y)
      if (d <= 3 && roomAt(current, f.position)?.id === here && (!best || d < best.d)) best = { id: f.id, d }
    }
    return best?.id
  }, [walking, pose, current])
  const openDog = (id: string) => {
    const dog = current.furniture.find((f) => f.id === id)
    if (dog && pose) {
      // Vor den Hund stellen (er schaut in Drehrichtung nach +y) und zu ihm hinunterschauen
      const r = (dog.rotation * Math.PI) / 180
      const spot = viewSpot(current, segments, dog.position, { x: -Math.sin(r), y: Math.cos(r) }) ?? pose.pos
      const face = { heading: Math.atan2(dog.position.x - spot.x, dog.position.y - spot.y), pitch: -0.55 }
      const route = findRoute(current, segments, pose.pos, spot)
      if (Math.hypot(spot.x - pose.pos.x, spot.y - pose.pos.y) > 0.3) input.walkRoute(route ?? [spot], face)
      else input.lookAt(face)
    }
    setDogMenu(id)
  }
  const wayLabel = (w: NonNullable<typeof nearWay>) => {
    if (w.link.kind === 'pool') {
      if (blocked.has(w.link.id)) return { title: 'Poolabdeckung öffnen', sub: 'Der Pool ist zugedeckt', aria: 'Poolabdeckung öffnen' }
      return w.fromEnd ? { title: 'Aus dem Pool steigen', sub: 'Über die Stufen', aria: 'Über die Stufen aus dem Pool steigen' } : { title: 'In den Pool steigen', sub: 'Über die Stufen', aria: 'Über die Stufen in den Pool steigen' }
    }
    const end = w.fromEnd ? w.link.start : w.link.end
    const to = end.kind === 'floor' ? home.floors.find((f) => f.id === end.floorId) : undefined
    return w.fromEnd ? { title: 'Treppe runter', sub: to?.name ?? '', aria: 'Treppe hinuntergehen' } : { title: 'Treppe hoch', sub: to?.name ?? '', aria: 'Treppe hinaufgehen' }
  }
  const takeWay = (w: NonNullable<typeof nearWay>) => {
    if (blocked.has(w.link.id)) {
      const pool = current.furniture.find((f) => f.id === w.link.itemId)
      if (pool) control(pool, { type: 'open' })
      return
    }
    // Um Treppe oder Becken herum zum Einstieg laufen, dann von selbst gehen
    const from = pose?.pos
    const route = from && pose?.mode !== 'basin' ? findRoute(current, segments, from, w.entry) : undefined
    input.climbVia(w.link.id, w.fromEnd, route ?? [w.entry])
  }
  // Oben oder unten an der Treppe angekommen: auf der anderen Etage ohne Überblendung weitergehen
  const changeFloor = (to: FloorChange) => {
    const target = home.floors.find((f) => f.id === to.floorId)
    const room = target && roomAt(target, to.pos)
    if (!target || !room) return
    input.reset()
    setFlyIn(false)
    setFlying(false)
    setArrival(to)
    setFloor(target.id)
    enterRoom(room.id)
  }
  const openHub = () => setHubOpen(true)
  const gotoPanel = (p: PanelSpot) => {
    const face = { heading: p.heading, pitch: Math.atan2(p.mountHeight - EYE, 0.75) }
    // Im selben Raum hinlaufen, sonst direkt davor versetzen (durch Wände kann man nicht laufen)
    if (pose && roomAt(current, pose.pos)?.id === roomAt(current, p.stand)?.id) input.walkTo(p.stand, face)
    else input.jumpTo(p.stand, face.heading, face.pitch)
  }
  // Eingabetaste bedient das Hauspanel, wenn man davor steht
  useEffect(() => {
    if (!nearPanel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || (e.target as HTMLElement).closest('input, textarea, select, button')) return
      if (useStore.getState().hubOpen || useStore.getState().deviceSheet) return
      e.preventDefault()
      setHubOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nearPanel, setHubOpen])

  const frameKey = `${scope}|${current.id}|${home.floors.length}`
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const view = useMemo(() => frame(walking ? [current] : floors, !walking && scope === 'house'), [frameKey, walking])
  // Ganzes Grundstück (alle Etagen) für den Garten im Rundgang
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const site = useMemo(() => frame(home.floors, false), [home.floors.length, ground])
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

  const goto = (r: Room) => {
    input.reset()
    setPose(null)
    setArrival(null)
    setFlyIn(!walking)
    setFlying(!walking)
    enterRoom(r.id)
  }

  return (
    <div className={`view3d ${walking ? 'walking' : 'overview'}`}>
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        flat={!modern}
        dpr={dpr}
        camera={{ fov: 42, position: [10, 10, 10] }}
        // Kantenglättung übernimmt bei „modern“ der Effekt-Composer (MSAA), doppelt kostet nur Leistung
        gl={{ antialias: !modern, preserveDrawingBuffer: false, powerPreference: 'high-performance' }}
        onPointerMissed={(e) => e.type === 'click' && !walking && select(null)}
      >
        <PerformanceMonitor
          flipflops={3}
          onDecline={() => setDpr((d) => Math.max(1, +(d - 0.25).toFixed(2)))}
          onIncline={() => setDpr((d) => Math.min(window.devicePixelRatio || 1, 1.75, +(d + 0.25).toFixed(2)))}
          onFallback={() => setDpr(1)}
        />
        <color attach="background" args={[new THREE.Color(modern ? '#ebe7e0' : '#dcd6cc').lerp(new THREE.Color('#1b2130'), 1 - day.sky).getStyle()]} />
        {walking && modern && day.sky > 0.35 && <Sky distance={4500} sunPosition={[day.dir.x, Math.max(day.dir.y, 0.02), day.dir.z]} turbidity={6} rayleigh={1.2 + day.warm * 1.5} mieCoefficient={0.004} />}
        <Lights center={site.target} radius={site.radius} modern={modern} walking={walking} day={day} sharp={!coarse} outside={outside} />
        {modern && <StudioEnvironment />}
        <EnvironmentLevel level={(0.12 + 0.88 * day.sky) * (outside ? 0.6 : 1)} />
        {walking && modern && <Garden center={site.target} radius={site.radius} elevation={ground.elevation} night={day.sky < 0.35} holes={groundHoles} yard={yard} />}
        {!walking && (
          <GroundDisc
            x={view.target.x}
            z={view.target.z}
            r={view.radius * 3 + 20}
            y={Math.min(...floors.map((f) => f.elevation)) - 0.081}
            holes={floors.some((f) => f.id === ground.id) ? groundHoles : []}
            color={new THREE.Color(modern ? SURFACES.ground.color : '#dcd6cc').lerp(new THREE.Color('#252a35'), 1 - day.sky).getStyle()}
          />
        )}
        <group ref={building}>
        {floors.filter((f) => !(walking && flying && f.level > current.level)).map((f) => (
          <FloorModel
            key={f.id}
            floor={f}
            below={floorBelow(home, f)}
            look={look}
            selection={selection}
            low={!walking && low && (scope !== 'house' || f.id === current.id)}
            walk={walking}
            shell={walking && f.id !== current.id ? (f.level > current.level ? 'above' : 'below') : undefined}
            lights={devices.get(f.id)!.lights}
            shutters={devices.get(f.id)!.shutters}
            onSelect={select}
            onDeviceOptions={openDeviceSheet}
            onHub={openHub}
            onPet={walking ? openDog : undefined}
            onRoom={(room, point) => {
              if (walking) {
                // Im Rundgang: zum angetippten Punkt laufen
                const to = { x: point.x, y: point.z }
                const route = pose && pose.mode === 'floor' && f.id === current.id ? findRoute(current, segments, pose.pos, to) : undefined
                input.walkRoute(route ?? [to])
              } else {
                if (f.id !== current.id) setFloor(f.id)
                goto(room)
              }
            }}
          />
        ))}
        </group>
        {walking && start ? (
          <WalkControls
            key={`${current.id}|${walkRoomId}`}
            start={start}
            segments={segments}
            elevation={current.elevation}
            input={input}
            flyIn={flyIn}
            onLanded={() => setFlying(false)}
            onPose={setPose}
            area={area}
            floorId={current.id}
            links={links}
            basins={basins}
            blocked={blocked}
            onFloor={changeFloor}
          />
        ) : (
          <>
            <OrbitControls makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI / 2 - 0.08} minDistance={1.5} maxDistance={120} />
            <CameraRig target={view.target} radius={view.radius} />
          </>
        )}
        <LabelPlacer layer={labelLayer} />
        {modern && (
          <EffectComposer multisampling={4}>
            <N8AO aoRadius={walking ? 0.45 : 0.9} intensity={walking ? 1.3 : 3} distanceFalloff={1} halfRes={coarse} quality={coarse ? 'performance' : 'medium'} />
            {/* Leuchtende Lampenschirme und Fernsehbild strahlen weich nach */}
            <Bloom luminanceThreshold={1.15} luminanceSmoothing={0.25} intensity={0.45} mipmapBlur />
            <ToneMapping mode={ToneMappingMode.NEUTRAL} />
            {/* Leicht abgedunkelte Ränder lenken den Blick in die Mitte */}
            <Vignette offset={0.4} darkness={0.28} />
          </EffectComposer>
        )}
      </Canvas>

      <div className="labels3d">
        {labelRooms.map((r) => (
          <button key={r.id} ref={labelLayer.bind(r.id)} type="button" className={currentLights.has(r.id) ? 'label3d lit' : 'label3d'} onClick={() => goto(r)} title={currentLights.has(r.id) ? `${r.name} betreten (Licht an)` : `${r.name} betreten`}>
            {currentLights.has(r.id) && <i className="lamp-dot" aria-label="Licht an" />}
            {r.name} <span aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      {walking && !flyIn && <div key={walkRoomId} className="fade" aria-hidden="true" />}
      <div className="overlay-3d">
        {walking ? (
          <>
            <button
              type="button"
              className="chip solid"
              onClick={() => {
                setPose(null)
                leaveWalk()
              }}
            >
              ‹ Übersicht
            </button>
            <span className="here">{here?.name ?? 'Unterwegs'}</span>
          </>
        ) : (
          <>
            <div className="seg" role="group" aria-label="Ausschnitt">
              <button type="button" className={scope === 'house' ? 'on' : ''} onClick={() => setScope('house')}>
                Haus
              </button>
              <button type="button" className={scope === 'floor' ? 'on' : ''} onClick={() => setScope('floor')}>
                Etage
              </button>
            </div>
            <button type="button" className={low ? 'chip on' : 'chip'} onClick={toggleLow} aria-pressed={low}>
              Wände niedrig
            </button>
          </>
        )}
        <label className={`chip daytime${hour === null ? '' : ' on'}`} title="Tageszeit: Sonnenstand und Licht">
          <Icon name={day.sun > 0.05 ? 'sun' : 'moon'} size={16} />
          <input type="range" min={0} max={23.75} step={0.25} value={shownHour} onChange={(e) => setHour(Number(e.target.value))} aria-label="Tageszeit" />
          <span>{hour === null ? 'Tag' : formatHour(shownHour)}</span>
        </label>
        {hour === null ? (
          <button type="button" className="chip" onClick={() => setHour(Math.round((clock.getHours() + clock.getMinutes() / 60) * 4) / 4)} title="Licht wie jetzt draußen">
            Jetzt
          </button>
        ) : (
          <button type="button" className="chip" onClick={() => setHour(null)} title="Gewohnte Darstellung bei Tageslicht">
            Standard
          </button>
        )}
        {!walking && (
          <button type="button" className="chip" onClick={startAr} disabled={arBusy} title="Wohnung als Miniatur in der echten Umgebung ansehen (iPhone und iPad)">
            <Icon name="cube" size={16} /> {arBusy ? 'Erstelle …' : 'In AR ansehen'}
          </button>
        )}
        <div className="seg look" role="group" aria-label="Darstellung">
          <button type="button" className={modern ? 'on' : ''} onClick={() => setLook('modern')}>
            Modern
          </button>
          <button type="button" className={!modern ? 'on' : ''} onClick={() => setLook('clay')}>
            Modell
          </button>
        </div>
      </div>

      {!walking && current.rooms.length > 0 && (
        <nav className="room-strip" aria-label="Räume betreten">
          {current.rooms.map((r) => (
            <button key={r.id} type="button" className={currentLights.has(r.id) ? 'chip lit' : 'chip'} onClick={() => goto(r)}>
              {currentLights.has(r.id) && <i className="lamp-dot" aria-label="Licht an" />}
              {r.name}
            </button>
          ))}
        </nav>
      )}

      {walking && (
        <>
          <Minimap floor={current} pose={pose} roomId={here?.id} onRoom={goto} panels={panels} onPanel={gotoPanel} />
          <Joystick input={input} />
          {nearPanel && (
            <button type="button" className="panel-prompt" onClick={openHub} aria-label="Hauspanel bedienen: Hauszentrale öffnen">
              <Icon name="hub" size={20} />
              <span>
                Hauspanel bedienen
                <small>{coarse ? 'oder aufs Panel tippen' : 'Eingabetaste oder aufs Panel klicken'}</small>
              </span>
            </button>
          )}
          {nearWay && (
            <button type="button" className="panel-prompt" onClick={() => takeWay(nearWay)} aria-label={wayLabel(nearWay).aria}>
              <Icon name={nearWay.link.kind === 'pool' ? 'blind' : 'stairs'} size={20} />
              <span>
                {wayLabel(nearWay).title}
                <small>{wayLabel(nearWay).sub}</small>
              </span>
            </button>
          )}
          {nearDog && !dogMenu && (
            <button type="button" className={`panel-prompt${nearWay || nearPanel ? ' second' : ''}`} onClick={() => openDog(nearDog)} aria-label="Hundemenü öffnen: dem Hund Befehle geben">
              <span className="paw" aria-hidden="true">🐾</span>
              <span>
                Mit dem Hund spielen
                <small>Sitz, Platz, Drehung, Streicheln</small>
              </span>
            </button>
          )}
          {dogMenu && current.furniture.some((f) => f.id === dogMenu) && <DogMenu id={dogMenu} onClose={() => setDogMenu(null)} />}
          {!nearPanel && !nearWay && !nearDog && !dogMenu && pose?.mode !== 'path' && <p className="tip">{coarse ? 'Ziehen schaut umher, Joystick läuft, Boden antippen geht dorthin.' : 'Ziehen schaut umher. Laufen mit W A S D oder Pfeiltasten, Boden anklicken geht dorthin.'}</p>}
        </>
      )}
      {!walking && <p className="tip">{arNote || 'Raum antippen, um hineinzugehen. Ziehen dreht, zwei Finger zoomen.'}</p>}
      {walking && current.rooms.length === 0 && <p className="tip">Diese Etage hat noch keine Räume.</p>}
      {/* Für Bildschirmleser: aktueller Raum */}
      <span className="sr-only" aria-live="polite">
        {walking ? `Du bist in: ${here?.name ?? ''}` : ''}
      </span>
    </div>
  )
}
