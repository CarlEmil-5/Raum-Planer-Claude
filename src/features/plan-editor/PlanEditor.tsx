import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { checkFitCached } from '../../core/fit'
import { measureTargets, pathLength, snapMeasure } from '../../core/measure'
import { footprint, furnitureParts } from '../../core/catalog'
import { addFixture, addOpening, addRoom, addWall, calibrateUnderlay, clampOpening, moveVertex, moveVertexInFloor, updateFixture, updateFurniture, updateOpening, updateUnderlay } from '../../core/commands'
import { fixturePose, SWITCH_KINDS, SWITCH_LABEL, switchOnWall } from '../../core/fixtures'
import {
  bounds,
  labelPoint,
  dist,
  distToSegment,
  formatArea,
  formatLength,
  pointInPolygon,
  polygonArea,
  projectOnSegment,
  samePoint,
  snapAngle,
  snapToGrid,
  snapToPoints,
} from '../../core/geometry'
import { DEFAULTS, type Fixture, type Floor, type Furniture, type Opening, type Vec2, type Wall } from '../../core/model'
import { deviceState, press, useDeviceVersion } from '../../app/devices'
import { pressCancel, pressEnd, pressStart } from '../../app/gestures'
import { formatTemp, isActive, isClimate, isSensor, roomLighting, shutterClosure, tapOpensOptions, type Controllable } from '../../core/devices'
import { useAssetUrl } from '../../app/assets'
import { useStore, type Selection } from '../../app/store'

/** Rasterweite für das Einrasten in m (5 cm) */
const GRID_SNAP = 0.05
/** Fang- und Treffer-Toleranz in Bildschirmpixeln */
const SNAP_PX = 12
const HIT_PX = 8
const HANDLE_PX = 14
/** Schaltersymbol: Radius in Pixeln (wächst mit dem Zoom bis 9 px) und Abstand vor der Wand */
const fixRadius = (scale: number) => Math.min(9, Math.max(5.5, scale * 0.1))
/** Ab dieser Bewegung in Pixeln wird aus einem Tippen ein Verschieben */
const TAP_SLOP = 10
const MIN_SCALE = 8
const MAX_SCALE = 400

interface View {
  /** Pixel pro Meter */
  scale: number
  /** Verschiebung in Pixeln */
  ox: number
  oy: number
}

type Drag =
  | { type: 'pan'; x: number; y: number; ox: number; oy: number }
  | { type: 'furniture'; id: string; start: Vec2; orig: Vec2; to: Vec2 }
  | { type: 'vertex'; from: Vec2; to: Vec2 }
  | { type: 'opening'; id: string; offset: number }
  | { type: 'fixture'; id: string; offset: number }
  | { type: 'underlay'; start: Vec2; orig: Vec2; to: Vec2 }

const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s))

function wallFrame(w: Wall) {
  const len = dist(w.a, w.b) || 1
  const u = { x: (w.b.x - w.a.x) / len, y: (w.b.y - w.a.y) / len }
  return { len, u, n: { x: -u.y, y: u.x } }
}

/** Passt die Ansicht so ein, dass der ganze Grundriss sichtbar ist. */
function fitView(floor: Floor, w: number, h: number): View {
  const u = floor.underlay?.visible ? floor.underlay : undefined
  const img = u ? [u.origin, { x: u.origin.x + u.width * u.metersPerPx, y: u.origin.y + u.height * u.metersPerPx }] : []
  const b = bounds([...floor.walls.flatMap((x) => [x.a, x.b]), ...floor.rooms.flatMap((r) => r.polygon), ...floor.furniture.map((f) => f.position), ...img])
  if (!b) return { scale: 60, ox: 80, oy: 80 }
  const pad = Math.max(16, Math.min(60, Math.min(w, h) * 0.08))
  const bw = Math.max(1, b.max.x - b.min.x)
  const bh = Math.max(1, b.max.y - b.min.y)
  const scale = clampScale(Math.min((w - 2 * pad) / bw, (h - 2 * pad) / bh))
  return { scale, ox: (w - bw * scale) / 2 - b.min.x * scale, oy: (h - bh * scale) / 2 - b.min.y * scale }
}

/** Außenbereiche im Plan leicht eingefärbt: Rasen grün, Holzdeck hellbraun, Steinplatten grau */
const OUTDOOR_FILL: Record<string, string> = { grass: '#e3f0d3', deck: '#f0e2cf', stone: '#ebe8e2', tiles: '#ebe8e2', wood: '#f0e2cf', carpet: '#efe3e3' }

export function PlanEditor({ floor }: { floor: Floor }) {
  const tool = useStore((s) => s.tool)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)
  const dispatch = useStore((s) => s.dispatch)
  const setTool = useStore((s) => s.setTool)
  const switchKind = useStore((s) => s.switchKind)
  const setSwitchKind = useStore((s) => s.setSwitchKind)
  const openDeviceSheet = useStore((s) => s.openDeviceSheet)
  const setHubOpen = useStore((s) => s.setHubOpen)
  // Gerätezustände (Licht an, Rollladenstellung) zeichnen das Symbol live mit
  const deviceVersion = useDeviceVersion()
  const underlayUrl = useAssetUrl(floor.underlay?.assetId)
  const [calibCm, setCalibCm] = useState('')

  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [view, setView] = useState<View>({ scale: 60, ox: 80, oy: 80 })
  // Angefangene Zeichnung, gültig nur für das Werkzeug, in dem sie begonnen wurde
  const [draftState, setDraftState] = useState<{ key: string; pts: Vec2[] }>({ key: '', pts: [] })
  const draft = useMemo(() => (draftState.key === tool ? draftState.pts : []), [draftState, tool])
  const setDraft = (pts: Vec2[]) => setDraftState({ key: tool, pts })
  const [cursor, setCursor] = useState<Vec2 | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const spaceDown = useRef(false)
  // Solange niemand selbst verschoben oder gezoomt hat, passt sich der Plan der Fenstergröße an
  const userMoved = useRef(false)
  // Touch: aktive Finger, Zwei-Finger-Zoom und verzögertes Tippen beim Zeichnen
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d0: number; mx: number; my: number; view: View } | null>(null)
  const pendingTap = useRef<{ id: number; x: number; y: number; alt: boolean } | null>(null)
  const blocked = useRef(false)
  // Gerät unter dem Finger: Tippen schaltet, Doppeltippen oder langes Drücken öffnet die Optionen, Ziehen verschiebt
  const devicePress = useRef<{ hit: Selection; x: number; y: number; moved: boolean } | null>(null)

  // Größe des Zeichenbereichs verfolgen, beim ersten Mal den Grundriss einpassen
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      setSize({ w: width, h: height })
      if (!userMoved.current && width > 0 && height > 0) setView(fitView(floor, width, height))
    })
    ro.observe(el)
    return () => ro.disconnect()
    // Nur beim Einhängen; die Etage wechselt über den key der Komponente
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const moveView = (v: View | ((old: View) => View)) => {
    userMoved.current = true
    setView(v)
  }

  const toWorld = useCallback(
    (clientX: number, clientY: number): Vec2 => {
      const r = svgRef.current!.getBoundingClientRect()
      return { x: (clientX - r.left - view.ox) / view.scale, y: (clientY - r.top - view.oy) / view.scale }
    },
    [view],
  )
  const sx = (x: number) => x * view.scale + view.ox
  const sy = (y: number) => y * view.scale + view.oy
  const pt = (p: Vec2) => `${sx(p.x)},${sy(p.y)}`

  // Vorschau während des Ziehens, ohne den Verlauf zu belasten
  const shown = useMemo<Floor>(() => {
    if (!drag) return floor
    if (drag.type === 'furniture') return { ...floor, furniture: floor.furniture.map((f) => (f.id === drag.id ? { ...f, position: drag.to } : f)) }
    if (drag.type === 'vertex') return moveVertexInFloor(floor, drag.from, drag.to)
    if (drag.type === 'underlay' && floor.underlay) return { ...floor, underlay: { ...floor.underlay, origin: drag.to } }
    if (drag.type === 'fixture') {
      return { ...floor, fixtures: floor.fixtures.map((x) => (x.id === drag.id ? { ...x, offset: drag.offset } : x)) }
    }
    if (drag.type === 'opening') {
      return {
        ...floor,
        openings: floor.openings.map((o) => {
          if (o.id !== drag.id) return o
          const w = floor.walls.find((x) => x.id === o.wallId)
          return w ? clampOpening({ ...o, offset: drag.offset }, dist(w.a, w.b)) : o
        }),
      }
    }
    return floor
  }, [floor, drag])
  // Licht an und Rollladenstellung, damit der Plan zeigt, was gerade los ist
  const lit = useMemo(
    () => roomLighting(floor, deviceState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floor, deviceVersion],
  )
  const shut = useMemo(
    () => shutterClosure(floor, deviceState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floor, deviceVersion],
  )
  // Passt-Prüfung läuft live mit, auch während ein Möbel gezogen wird
  const fitIssues = useMemo(() => checkFitCached(shown), [shown])
  const fitBy = useMemo(() => {
    const m = new Map<string, 'error' | 'warn'>()
    for (const i of fitIssues) for (const id of i.furnitureIds) if (m.get(id) !== 'error') m.set(id, i.severity)
    return m
  }, [fitIssues])
  const blockedDoors = useMemo(() => new Set(fitIssues.flatMap((i) => (i.openingId ? [i.openingId] : []))), [fitIssues])

  const snapPoints = useMemo(() => {
    const pts: Vec2[] = []
    for (const w of floor.walls) pts.push(w.a, w.b)
    for (const r of floor.rooms) pts.push(...r.polygon)
    pts.push(...draft)
    return pts
  }, [floor, draft])

  const targets = useMemo(() => (tool === 'measure' ? measureTargets(floor) : null), [tool, floor])
  /** Messen: an Ecken und Kanten fangen, Alt misst frei */
  const measureAt = (raw: Vec2, alt: boolean) => (targets && !alt ? snapMeasure(raw, targets, SNAP_PX / view.scale).point : raw)
  const cursorAt = (raw: Vec2, alt: boolean) => (tool === 'wall' || tool === 'room' ? snap(raw, alt) : tool === 'measure' ? measureAt(raw, alt) : raw)

  /** Fang: erst an vorhandene Punkte, sonst Winkel (ohne Alt) und Raster. */
  const snap = (raw: Vec2, alt: boolean, exclude?: Vec2): Vec2 => {
    const hit = snapToPoints(raw, exclude ? snapPoints.filter((p) => !samePoint(p, exclude)) : snapPoints, SNAP_PX / view.scale)
    if (hit) return hit
    let p = raw
    const last = draft.at(-1)
    if (last && !alt) p = snapAngle(last, p, 45)
    return snapToGrid(p, GRID_SNAP)
  }

  const finishDraft = () => {
    if (tool === 'wall') setDraft([])
    if (tool === 'room' && draft.length >= 3) {
      dispatch(addRoom(floor.id, `Raum ${floor.rooms.length + 1}`, draft))
      setDraft([])
    }
  }

  /** Nächste Wand unter dem Zeiger, für Türen und Fenster */
  const wallAt = (p: Vec2) => {
    let best: { wall: Wall; along: number; d: number } | null = null
    for (const w of floor.walls) {
      const r = projectOnSegment(p, w.a, w.b)
      const tol = Math.max(SNAP_PX / view.scale, w.thickness / 2 + 0.05)
      if (r.dist <= tol && (!best || r.dist < best.d)) best = { wall: w, along: r.along, d: r.dist }
    }
    return best
  }

  const openingDraft = (p: Vec2 | null): Opening | null => {
    if (!p || (tool !== 'door' && tool !== 'window')) return null
    const hit = wallAt(p)
    if (!hit) return null
    const d = DEFAULTS[tool]
    const len = dist(hit.wall.a, hit.wall.b)
    const offset = Math.round(hit.along / 0.01) * 0.01
    return clampOpening({ id: 'draft', wallId: hit.wall.id, kind: tool, offset, ...d }, len)
  }

  /** Vorschau des Schalter-Werkzeugs: Schalter auf der Wand unter dem Zeiger */
  const switchDraft = (p: Vec2 | null): Fixture | null => {
    if (!p || tool !== 'switch') return null
    const hit = wallAt(p)
    return hit ? switchOnWall(floor, switchKind, hit.wall, hit.along, p, 'draft') : null
  }
  /** Mittelpunkt des Schaltersymbols: etwas vor der Wand, damit es nicht in der Wand verschwindet */
  const fixtureAt = (fl: Floor, fx: Fixture) => {
    const { point, normal } = fixturePose(fl, fx)
    const k = (fixRadius(view.scale) + 3) / view.scale
    return { x: point.x + normal.x * k, y: point.y + normal.y * k, point, normal }
  }

  const handles = useMemo(() => {
    if (tool !== 'select' || !selection) return []
    if (selection.kind === 'wall') {
      const w = floor.walls.find((x) => x.id === selection.id)
      return w ? [w.a, w.b] : []
    }
    if (selection.kind === 'room') return floor.rooms.find((x) => x.id === selection.id)?.polygon ?? []
    return []
  }, [tool, selection, floor])

  const drawOrder = useMemo(() => [...shown.furniture].sort((a, b) => a.size.h - b.size.h), [shown.furniture])

  /** Bedienbares Gerät hinter einem Treffer: Schalter mit Gerät, Hauspanel oder Fernseher */
  const deviceOf = (hit: Selection | null): { item: Controllable; panel: boolean } | null => {
    if (hit?.kind === 'fixture') {
      const fx = floor.fixtures.find((x) => x.id === hit.id)
      if (fx?.kind === 'panel') return { item: fx, panel: true }
      return fx?.device ? { item: fx, panel: false } : null
    }
    if (hit?.kind === 'furniture') {
      const f = floor.furniture.find((x) => x.id === hit.id)
      return f?.device ? { item: f, panel: false } : null
    }
    return null
  }
  // Heizung und Klimaanlage öffnen schon beim Tippen den Drehregler
  const tapDevice = (d: { item: Controllable; panel: boolean }) => (d.panel ? setHubOpen(true) : tapOpensOptions(d.item) ? openDeviceSheet(floor.id, d.item.id) : press(d.item))
  const openOptions = (d: { item: Controllable; panel: boolean }) => (d.panel ? setHubOpen(true) : openDeviceSheet(floor.id, d.item.id))

  const hitTest = (p: Vec2): Selection | null => {
    const tol = HIT_PX / view.scale
    for (const fx of [...shown.fixtures].reverse()) if (dist(p, fixtureAt(shown, fx)) <= (fixRadius(view.scale) + 4) / view.scale) return { kind: 'fixture', id: fx.id }
    for (const f of [...drawOrder].reverse()) if (f.size.h > 0.05 && pointInPolygon(p, footprint(f.position, f.rotation, f.size.w, f.size.d))) return { kind: 'furniture', id: f.id }
    for (const o of floor.openings) {
      const w = floor.walls.find((x) => x.id === o.wallId)
      if (!w) continue
      const r = projectOnSegment(p, w.a, w.b)
      if (r.dist <= Math.max(tol, w.thickness / 2) && Math.abs(r.along - o.offset) <= o.width / 2) return { kind: 'opening', id: o.id }
    }
    for (const w of floor.walls) if (distToSegment(p, w.a, w.b) <= Math.max(tol, w.thickness / 2)) return { kind: 'wall', id: w.id }
    for (const f of [...drawOrder].reverse()) if (pointInPolygon(p, footprint(f.position, f.rotation, f.size.w, f.size.d))) return { kind: 'furniture', id: f.id }
    for (const r of [...floor.rooms].reverse()) if (pointInPolygon(p, r.polygon)) return { kind: 'room', id: r.id }
    return null
  }

  /** Klick bzw. Tippen mit dem aktiven Werkzeug */
  const primaryAction = (clientX: number, clientY: number, alt: boolean) => {
    const raw = toWorld(clientX, clientY)
    if (tool === 'door' || tool === 'window') {
      const o = openingDraft(raw)
      if (!o) return
      const { id: _draft, ...rest } = o
      void _draft
      const id = crypto.randomUUID()
      dispatch(addOpening(floor.id, rest, id))
      select({ kind: 'opening', id })
      return
    }
    if (tool === 'switch') {
      const fx = switchDraft(raw)
      if (!fx) return
      const id = crypto.randomUUID()
      dispatch(addFixture(floor.id, switchOnWall(floor, switchKind, floor.walls.find((w) => w.id === fx.wallId)!, fx.offset!, raw, id)))
      select({ kind: 'fixture', id })
      return
    }
    if (tool === 'measure') {
      setDraft([...draft, measureAt(raw, alt)])
      return
    }
    if (tool === 'calibrate') {
      if (draft.length < 2) setDraft([...draft, snapToPoints(raw, snapPoints, SNAP_PX / view.scale) ?? raw])
      return
    }
    const p = snap(raw, alt)
    if (tool === 'wall') {
      const last = draft.at(-1)
      if (last && dist(last, p) < 0.01) {
        setDraft([]) // zweimal auf denselben Punkt beendet die Wandkette
        return
      }
      if (last) dispatch(addWall(floor.id, last, p))
      setDraft([p])
    } else if (tool === 'room') {
      if (draft.length >= 3 && dist(draft[0], p) < 0.01) {
        finishDraft()
        return
      }
      setDraft([...draft, p])
    }
  }

  const startPan = (e: React.PointerEvent) => setDrag({ type: 'pan', x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy })

  const onPointerDown = (e: React.PointerEvent) => {
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    // Zweiter Finger: Zwei-Finger-Zoom, laufende Aktion abbrechen
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const r = svgRef.current!.getBoundingClientRect()
      pinch.current = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, view }
      pendingTap.current = null
      devicePress.current = null
      pressCancel()
      setDrag(null)
      blocked.current = true
      return
    }
    if (pointers.current.size > 2) return

    if (e.button === 1 || spaceDown.current) {
      startPan(e)
      return
    }
    if (e.button !== 0) return
    const raw = toWorld(e.clientX, e.clientY)

    if (tool === 'select' || tool === 'furniture') {
      // Griffe an Ecken zuerst
      const h = handles.find((q) => dist(q, raw) <= HANDLE_PX / view.scale)
      if (h) {
        setDrag({ type: 'vertex', from: h, to: h })
        return
      }
      const hit = hitTest(raw)
      const device = deviceOf(hit)
      if (device && hit) {
        // Geräte (Schalter, Steckdosen, Fernseher, Hauspanel) werden nicht ausgewählt, sondern bedient
        devicePress.current = { hit, x: e.clientX, y: e.clientY, moved: false }
        pressStart(() => {
          setDrag(null)
          openOptions(device)
        })
      } else select(hit)
      if (hit?.kind === 'furniture') {
        const f = floor.furniture.find((x) => x.id === hit.id)!
        setDrag({ type: 'furniture', id: f.id, start: raw, orig: f.position, to: f.position })
      } else if (hit?.kind === 'opening') {
        const o = floor.openings.find((x) => x.id === hit.id)!
        setDrag({ type: 'opening', id: o.id, offset: o.offset })
      } else if (hit?.kind === 'fixture') {
        const fx = floor.fixtures.find((x) => x.id === hit.id)!
        if (fx.wallId && fx.offset !== undefined) setDrag({ type: 'fixture', id: fx.id, offset: fx.offset })
      } else if (!hit || hit.kind === 'room') {
        startPan(e)
      }
      return
    }

    if (tool === 'underlay') {
      if (floor.underlay) setDrag({ type: 'underlay', start: raw, orig: floor.underlay.origin, to: floor.underlay.origin })
      else startPan(e)
      return
    }

    // Zeichenwerkzeuge: Maus sofort, Touch erst beim Loslassen (damit Zoomen mit zwei Fingern nichts zeichnet)
    if (e.pointerType === 'touch') {
      pendingTap.current = { id: e.pointerId, x: e.clientX, y: e.clientY, alt: false }
      setCursor(cursorAt(raw, false))
      return
    }
    primaryAction(e.clientX, e.clientY, e.altKey)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const r = svgRef.current!.getBoundingClientRect()
      const p = pinch.current
      const mx = (a.x + b.x) / 2 - r.left
      const my = (a.y + b.y) / 2 - r.top
      const scale = clampScale((p.view.scale * Math.hypot(a.x - b.x, a.y - b.y)) / p.d0)
      const wx = (p.mx - p.view.ox) / p.view.scale
      const wy = (p.my - p.view.oy) / p.view.scale
      moveView({ scale, ox: mx - wx * scale, oy: my - wy * scale })
      return
    }
    if (blocked.current) return

    const tap = pendingTap.current
    if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > TAP_SLOP) {
      // Aus dem Tippen wird ein Verschieben des Plans
      pendingTap.current = null
      setDrag({ type: 'pan', x: tap.x, y: tap.y, ox: view.ox, oy: view.oy })
      return
    }

    const dp = devicePress.current
    if (dp && !dp.moved && Math.hypot(e.clientX - dp.x, e.clientY - dp.y) > TAP_SLOP) {
      // Aus dem Tippen wird ein Verschieben: jetzt erst auswählen
      dp.moved = true
      pressCancel()
      select(dp.hit)
    }
    const raw = toWorld(e.clientX, e.clientY)
    if (drag) {
      if (dp && !dp.moved) return
      if (drag.type === 'pan') moveView((v) => ({ ...v, ox: drag.ox + e.clientX - drag.x, oy: drag.oy + e.clientY - drag.y }))
      else if (drag.type === 'furniture') {
        const to = { x: drag.orig.x + raw.x - drag.start.x, y: drag.orig.y + raw.y - drag.start.y }
        setDrag({ ...drag, to: e.altKey ? to : snapToGrid(to, 0.01) })
      } else if (drag.type === 'vertex') {
        const hit = snapToPoints(raw, snapPoints.filter((p) => !samePoint(p, drag.from)), SNAP_PX / view.scale)
        setDrag({ ...drag, to: hit ?? snapToGrid(raw, e.altKey ? 0.01 : GRID_SNAP) })
      } else if (drag.type === 'underlay') {
        setDrag({ ...drag, to: { x: drag.orig.x + raw.x - drag.start.x, y: drag.orig.y + raw.y - drag.start.y } })
      } else if (drag.type === 'opening') {
        const o = floor.openings.find((x) => x.id === drag.id)
        const w = o && floor.walls.find((x) => x.id === o.wallId)
        if (w) setDrag({ ...drag, offset: Math.round(projectOnSegment(raw, w.a, w.b).along / 0.01) * 0.01 })
      } else if (drag.type === 'fixture') {
        const fx = floor.fixtures.find((x) => x.id === drag.id)
        const w = fx && floor.walls.find((x) => x.id === fx.wallId)
        if (w) {
          const len = dist(w.a, w.b)
          const along = Math.round(projectOnSegment(raw, w.a, w.b).along / 0.01) * 0.01
          setDrag({ ...drag, offset: Math.min(Math.max(along, 0.05), Math.max(0.05, len - 0.05)) })
        }
      }
      return
    }
    setCursor(cursorAt(raw, e.altKey))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (pointers.current.size === 0) blocked.current = false

    const tap = pendingTap.current
    if (tap && tap.id === e.pointerId) {
      pendingTap.current = null
      primaryAction(e.clientX, e.clientY, false)
      setCursor(null)
      return
    }
    const dp = devicePress.current
    devicePress.current = null
    if (dp && !dp.moved) {
      setDrag(null)
      const device = deviceOf(dp.hit)
      if (device) pressEnd(dp.hit.id, () => tapDevice(device), () => openOptions(device))
      return
    }
    if (!drag) return
    if (drag.type === 'furniture' && !samePoint(drag.to, drag.orig)) dispatch(updateFurniture(floor.id, drag.id, { position: drag.to }))
    if (drag.type === 'vertex' && !samePoint(drag.from, drag.to)) dispatch(moveVertex(floor.id, drag.from, drag.to))
    if (drag.type === 'underlay' && !samePoint(drag.to, drag.orig)) dispatch(updateUnderlay(floor.id, { origin: drag.to }))
    if (drag.type === 'opening') {
      const o = floor.openings.find((x) => x.id === drag.id)
      if (o && Math.abs(o.offset - drag.offset) > 1e-6) dispatch(updateOpening(floor.id, drag.id, { offset: drag.offset }))
    }
    if (drag.type === 'fixture') {
      const fx = shown.fixtures.find((x) => x.id === drag.id)
      if (fx && Math.abs((floor.fixtures.find((x) => x.id === drag.id)?.offset ?? 0) - drag.offset) > 1e-6) dispatch(updateFixture(floor.id, drag.id, { offset: drag.offset, position: fixturePose(shown, fx).point }))
    }
    setDrag(null)
  }

  const onPointerCancel = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    pinch.current = null
    pendingTap.current = null
    devicePress.current = null
    pressCancel()
    if (pointers.current.size === 0) blocked.current = false
    setDrag(null)
  }

  // Zoomen um den Mauszeiger (auch Trackpad-Pinch, der als Wheel mit ctrlKey ankommt)
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      userMoved.current = true
      const r = el.getBoundingClientRect()
      const mx = e.clientX - r.left
      const my = e.clientY - r.top
      if (!e.ctrlKey && !e.metaKey) {
        // Zwei-Finger-Wischen bzw. Mausrad verschiebt, Pinch oder Strg/Cmd + Rad zoomt
        setView((v) => ({ ...v, ox: v.ox - e.deltaX, oy: v.oy - e.deltaY }))
        return
      }
      const factor = Math.exp(-e.deltaY * 0.01)
      setView((v) => {
        const scale = clampScale(v.scale * factor)
        const k = scale / v.scale
        return { scale, ox: mx - (mx - v.ox) * k, oy: my - (my - v.oy) * k }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Tastatur: Esc bricht ab, Enter schließt Raum, Leertaste zum Verschieben
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return
      if (e.key === 'Escape') setDraft([])
      if (e.key === 'Enter') finishDraft()
      if (e.key === ' ') spaceDown.current = true
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') spaceDown.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  })

  // Raster: feinere Linien ab genügend Zoom, Meterlinien immer
  const grid = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = []
    const x0 = Math.floor(-view.ox / view.scale)
    const x1 = Math.ceil((size.w - view.ox) / view.scale)
    const y0 = Math.floor(-view.oy / view.scale)
    const y1 = Math.ceil((size.h - view.oy) / view.scale)
    const step = view.scale >= 120 ? 0.1 : view.scale >= 30 ? 0.5 : 1
    for (let i = 0, x = x0; x <= x1; x = x0 + ++i * step) lines.push({ x1: x, y1: y0, x2: x, y2: y1, major: Math.abs(x - Math.round(x)) < 1e-6 })
    for (let i = 0, y = y0; y <= y1; y = y0 + ++i * step) lines.push({ x1: x0, y1: y, x2: x1, y2: y, major: Math.abs(y - Math.round(y)) < 1e-6 })
    return lines
  }, [view, size])

  const last = draft.at(-1)
  const isSel = (kind: string, id: string) => selection?.kind === kind && selection.id === id
  const preview = openingDraft(cursor)
  const switchPreview = switchDraft(cursor)

  const zoom = (factor: number) =>
    moveView((v) => {
      const scale = clampScale(v.scale * factor)
      const k = scale / v.scale
      const cx = size.w / 2
      const cy = size.h / 2
      return { scale, ox: cx - (cx - v.ox) * k, oy: cy - (cy - v.oy) * k }
    })

  const renderOpening = (o: Opening, cls: string) => {
    const w = shown.walls.find((x) => x.id === o.wallId)
    if (!w) return null
    const { u, n } = wallFrame(w)
    const c = { x: w.a.x + u.x * o.offset, y: w.a.y + u.y * o.offset }
    const p1 = { x: c.x - (u.x * o.width) / 2, y: c.y - (u.y * o.width) / 2 }
    const p2 = { x: c.x + (u.x * o.width) / 2, y: c.y + (u.y * o.width) / 2 }
    const t = w.thickness / 2
    const off = (p: Vec2, k: number) => ({ x: p.x + n.x * k, y: p.y + n.y * k })
    const leaf = off(p1, o.width)
    const r = o.width * view.scale
    return (
      <g key={o.id} className={`opening ${o.kind} ${cls}`}>
        <line className="gap" x1={sx(p1.x)} y1={sy(p1.y)} x2={sx(p2.x)} y2={sy(p2.y)} strokeWidth={Math.max(3, w.thickness * view.scale) + 2} />
        <line className="jamb" x1={sx(off(p1, -t).x)} y1={sy(off(p1, -t).y)} x2={sx(off(p1, t).x)} y2={sy(off(p1, t).y)} />
        <line className="jamb" x1={sx(off(p2, -t).x)} y1={sy(off(p2, -t).y)} x2={sx(off(p2, t).x)} y2={sy(off(p2, t).y)} />
        {o.kind === 'door' && (
          <>
            <line className="leaf" x1={sx(p1.x)} y1={sy(p1.y)} x2={sx(leaf.x)} y2={sy(leaf.y)} />
            <path className="swing" d={`M ${sx(p2.x)} ${sy(p2.y)} A ${r} ${r} 0 0 1 ${sx(leaf.x)} ${sy(leaf.y)}`} />
          </>
        )}
        {o.kind === 'window' && shut.has(o.id) && cls !== 'draft' && (() => {
          // Rollladen außen vor dem Fenster: Balken, je dunkler desto weiter zu
          const probe = off(c, t + 0.25)
          const outside = shown.rooms.some((rm) => !rm.outdoor && pointInPolygon(probe, rm.polygon)) ? -1 : 1
          const a = off(p1, outside * (t + 3 / view.scale))
          const b = off(p2, outside * (t + 3 / view.scale))
          const v = shut.get(o.id)!
          return (
            <line className="shutter" x1={sx(a.x)} y1={sy(a.y)} x2={sx(b.x)} y2={sy(b.y)} style={{ opacity: 0.25 + 0.75 * v, strokeWidth: 2 + 3 * v }}>
              <title>{v >= 0.995 ? 'Rollladen zu' : v <= 0.005 ? 'Rollladen offen' : `Rollladen ${Math.round((1 - v) * 100)} % offen`}</title>
            </line>
          )
        })()}
        {o.kind === 'window' && (
          <>
            <line className="pane" x1={sx(off(p1, -t / 2).x)} y1={sy(off(p1, -t / 2).y)} x2={sx(off(p2, -t / 2).x)} y2={sy(off(p2, -t / 2).y)} />
            <line className="pane" x1={sx(off(p1, t / 2).x)} y1={sy(off(p1, t / 2).y)} x2={sx(off(p2, t / 2).x)} y2={sy(off(p2, t / 2).y)} />
          </>
        )}
      </g>
    )
  }

  const renderFixture = (fx: Fixture, cls: string) => {
    const c = fixtureAt(shown, fx)
    const st = cls.includes('draft') ? undefined : deviceState(fx)
    const on = (st?.kind === 'light' || st?.kind === 'outlet' || isClimate(st)) && isActive(st)
    const alert = isSensor(st) && st.active
    const closed = st?.kind === 'cover' ? 1 - st.position / 100 : 0
    const x = sx(c.x)
    const y = sy(c.y)
    const r = fixRadius(view.scale)
    return (
      <g key={fx.id} className={`fixture ${fx.kind}${on ? ' on' : ''}${alert ? ' alert' : ''} ${cls}`}>
        <title>{fx.name}</title>
        <line className="stem" x1={sx(c.point.x)} y1={sy(c.point.y)} x2={x - c.normal.x * r} y2={y - c.normal.y * r} />
        {fx.kind === 'blind' ? (
          <>
            <rect className="body" x={x - r} y={y - r} width={2 * r} height={2 * r} rx={3} />
            {closed > 0.01 && <rect className="fill" x={x - r + 2} y={y - r + 2} width={2 * r - 4} height={(2 * r - 4) * closed} rx={1.5} />}
            <path className="glyph" d={`M ${x - r * 0.45} ${y - r * 0.1} l ${r * 0.45} ${-r * 0.45} l ${r * 0.45} ${r * 0.45} M ${x - r * 0.45} ${y + r * 0.2} l ${r * 0.45} ${r * 0.45} l ${r * 0.45} ${-r * 0.45}`} />
          </>
        ) : fx.kind === 'socket' ? (
          <>
            <circle className="body" cx={x} cy={y} r={r} />
            <circle className="glyph-dot" cx={x - r * 0.38} cy={y} r={Math.max(1.2, r * 0.16)} />
            <circle className="glyph-dot" cx={x + r * 0.38} cy={y} r={Math.max(1.2, r * 0.16)} />
          </>
        ) : fx.kind === 'heater' || fx.kind === 'ac' ? (
          <>
            {/* Heizkörper mit Rippen bzw. Klimagerät mit Luftlamellen, längs der Wand */}
            <g transform={`rotate(${(Math.atan2(c.normal.y, c.normal.x) * 180) / Math.PI + 90} ${x} ${y})`}>
              <rect className="body" x={x - r * 1.6} y={y - r * 0.7} width={3.2 * r} height={1.4 * r} rx={fx.kind === 'ac' ? r * 0.5 : 2} />
              <path
                className="glyph"
                d={
                  fx.kind === 'heater'
                    ? [-0.8, 0, 0.8].map((k) => `M ${x + r * k} ${y - r * 0.4} V ${y + r * 0.4}`).join(' ')
                    : `M ${x - r * 1.1} ${y - r * 0.1} H ${x + r * 1.1} M ${x - r * 0.9} ${y + r * 0.3} H ${x + r * 0.9}`
                }
              />
            </g>
            {isClimate(st) && st.on && r >= 7 && (
              <text className="temp-label" x={x + c.normal.x * r * 1.9} y={y + c.normal.y * r * 1.9 + 3.5} textAnchor="middle">
                {formatTemp(st.target, false)}
              </text>
            )}
          </>
        ) : fx.kind === 'contact' || fx.kind === 'smoke' || fx.kind === 'motion' ? (
          <>
            {/* Melder: Fensterkontakt eckig, Rauchmelder rund mit Ring, Bewegungsmelder mit Fächer. Aktiv leuchtet er rot bzw. orange. */}
            {fx.kind === 'contact' ? (
              <rect className="body" x={x - r * 0.75} y={y - r * 0.75} width={1.5 * r} height={1.5 * r} rx={2} />
            ) : (
              <circle className="body" cx={x} cy={y} r={r * 0.9} />
            )}
            {fx.kind === 'smoke' && <circle className="glyph" cx={x} cy={y} r={r * 0.45} fill="none" />}
            {fx.kind === 'motion' && (
              <path className="glyph" d={`M ${x} ${y} l ${c.normal.x * r * 0.6 - c.normal.y * r * 0.5} ${c.normal.y * r * 0.6 + c.normal.x * r * 0.5} M ${x} ${y} l ${c.normal.x * r * 0.6 + c.normal.y * r * 0.5} ${c.normal.y * r * 0.6 - c.normal.x * r * 0.5}`} />
            )}
            {fx.kind === 'contact' && <path className="glyph" d={`M ${x - r * 0.35} ${y} H ${x + r * 0.35}`} />}
          </>
        ) : fx.kind === 'panel' ? (
          <>
            <rect className="body" x={x - r * 1.25} y={y - r * 0.85} width={2.5 * r} height={1.7 * r} rx={2.5} />
            <rect className="screen" x={x - r * 0.95} y={y - r * 0.55} width={1.9 * r} height={1.1 * r} rx={1} />
          </>
        ) : (
          <>
            <circle className="body" cx={x} cy={y} r={r} />
            <path className="glyph" d={`M ${x - r * 0.7} ${y + r * 0.7} L ${x + r * 0.7} ${y - r * 0.7}`} />
          </>
        )}
      </g>
    )
  }

  const renderFurniture = (f: Furniture) => {
    const fit = fitBy.get(f.id)
    const tv = f.device ? deviceState(f) : undefined
    const parts = furnitureParts(f.shape, f.size).sort((a, b) => a.y + a.h - (b.y + b.h))
    return (
      <g
        key={f.id}
        className={`furn${isSel('furniture', f.id) ? ' sel' : ''}${fit ? ` fit-${fit}` : ''}${tv?.kind === 'media' && tv.on ? ' tv-on' : ''}`}
        transform={`translate(${sx(f.position.x)} ${sy(f.position.y)}) rotate(${f.rotation}) scale(${view.scale})`}
      >
        {parts.map((p, i) =>
          p.kind === 'box' ? (
            <rect key={i} className={p.tone} x={p.x - p.w / 2} y={p.z - p.d / 2} width={p.w} height={p.d} vectorEffect="non-scaling-stroke" />
          ) : (
            <ellipse key={i} className={p.tone} cx={p.x} cy={p.z} rx={p.w / 2} ry={p.d / 2} vectorEffect="non-scaling-stroke" />
          ),
        )}
      </g>
    )
  }

  return (
    <div className="plan-wrap">
      <svg
        ref={svgRef}
        className={`plan tool-${tool}${drag?.type === 'pan' ? ' panning' : ''}${shown.underlay?.visible && underlayUrl ? ' traced' : ''}`}
        role="application"
        aria-label="Grundriss-Editor"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={() => !drag && setCursor(null)}
        onDoubleClick={finishDraft}
      >
        <g className="grid">
          {grid.map((l, i) => (
            <line key={i} x1={sx(l.x1)} y1={sy(l.y1)} x2={sx(l.x2)} y2={sy(l.y2)} className={l.major ? 'major' : 'minor'} />
          ))}
        </g>

        {shown.underlay?.visible && underlayUrl && (
          <image
            className="underlay"
            href={underlayUrl}
            x={sx(shown.underlay.origin.x)}
            y={sy(shown.underlay.origin.y)}
            width={shown.underlay.width * shown.underlay.metersPerPx * view.scale}
            height={shown.underlay.height * shown.underlay.metersPerPx * view.scale}
            opacity={shown.underlay.opacity}
            preserveAspectRatio="none"
          />
        )}

        <g className="rooms">
          {shown.rooms.map((r) => (
            <polygon
              key={r.id}
              className={`room${isSel('room', r.id) ? ' sel' : ''}${lit.has(r.id) ? ' lit' : ''}`}
              style={{ ...(lit.has(r.id) ? { '--lit': `${Math.round(10 + 22 * lit.get(r.id)!)}%` } : {}), ...(r.outdoor ? { '--room': OUTDOOR_FILL[r.surface ?? 'grass'] ?? OUTDOOR_FILL.grass } : {}) } as React.CSSProperties}
              points={r.polygon.map(pt).join(' ')}
            />
          ))}
        </g>

        <g className="furniture">{drawOrder.map(renderFurniture)}</g>

        <g className="walls">
          {shown.walls.map((w) => (
            <line
              key={w.id}
              className={isSel('wall', w.id) ? 'wall sel' : 'wall'}
              x1={sx(w.a.x)}
              y1={sy(w.a.y)}
              x2={sx(w.b.x)}
              y2={sy(w.b.y)}
              strokeWidth={Math.max(3, w.thickness * view.scale)}
            />
          ))}
        </g>

        <g className="openings">
          {shown.openings.map((o) => renderOpening(o, `${isSel('opening', o.id) ? 'sel' : ''}${blockedDoors.has(o.id) ? ' fit-error' : ''}`))}
          {preview && renderOpening(preview, 'draft')}
        </g>

        <g className="fixtures">
          {shown.fixtures.map((fx) => renderFixture(fx, isSel('fixture', fx.id) ? 'sel' : ''))}
          {switchPreview && renderFixture(switchPreview, 'draft')}
        </g>

        {view.scale >= 25 && (
          <g className="dims">
            {shown.walls.map((w) => {
              // Maß nur, wenn es neben die Wand passt
              if (dist(w.a, w.b) * view.scale < 64) return null
              const mx = (w.a.x + w.b.x) / 2
              const my = (w.a.y + w.b.y) / 2
              const ang = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI
              const upright = ang > 90 || ang < -90 ? ang + 180 : ang
              return (
                <text key={w.id} className="dim" transform={`translate(${sx(mx)} ${sy(my)}) rotate(${upright}) translate(0 ${-6 - (w.thickness * view.scale) / 2})`}>
                  {formatLength(dist(w.a, w.b))}
                </text>
              )
            })}
          </g>
        )}

        <g className="labels">
          {shown.rooms.map((r) => {
            const c = labelPoint(r.polygon)
            const b = bounds(r.polygon)!
            // Beschriftung nur, wenn sie in den Raum passt (sonst überlappen Namen beim Herauszoomen)
            const px = (b.max.x - b.min.x) * view.scale
            const showName = px > r.name.length * 8 + 8
            return (
              <g key={r.id}>
                {showName && (
                  <text x={sx(c.x)} y={sy(c.y) - 4} className="room-name">
                    {r.name}
                  </text>
                )}
                {px > 70 && (
                  <text x={sx(c.x)} y={sy(c.y) + (showName ? 13 : 4)} className="room-area">
                    {formatArea(polygonArea(r.polygon))}
                  </text>
                )}
              </g>
            )
          })}
        </g>

        {/* Passt-Prüfung: Hinweiszeichen an jeder Problemstelle */}
        <g className="fit-marks" aria-hidden="true">
          {fitIssues.map((i) => (
            <g key={i.key} className={i.severity} transform={`translate(${sx(i.at.x)} ${sy(i.at.y)})`}>
              <title>{i.message}</title>
              <circle r={9} />
              <text y={4}>!</text>
            </g>
          ))}
        </g>

        {handles.map((h, i) => {
          const at = drag?.type === 'vertex' && samePoint(drag.from, h) ? drag.to : h
          return <circle key={i} className="handle" cx={sx(at.x)} cy={sy(at.y)} r={7} />
        })}

        {tool === 'measure' && draft.length > 0 && (
          <g className="measure">
            {[...draft, ...(cursor ? [cursor] : [])].slice(1).map((p, i, arr) => {
              const a = i === 0 ? draft[0] : arr[i - 1]
              const live = i >= draft.length - 1
              const len = dist(a, p)
              if (len < 0.005) return null
              const ang = (Math.atan2(p.y - a.y, p.x - a.x) * 180) / Math.PI
              const up = ang > 90 || ang < -90 ? ang + 180 : ang
              return (
                <g key={i} className={live ? 'seg live' : 'seg'}>
                  <line x1={sx(a.x)} y1={sy(a.y)} x2={sx(p.x)} y2={sy(p.y)} />
                  <text transform={`translate(${sx((a.x + p.x) / 2)} ${sy((a.y + p.y) / 2)}) rotate(${up}) translate(0 -8)`}>{formatLength(len)}</text>
                </g>
              )
            })}
            {draft.map((p, i) => (
              <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4} />
            ))}
          </g>
        )}
        {cursor && tool === 'measure' && <circle className="cursor measure-cursor" cx={sx(cursor.x)} cy={sy(cursor.y)} r={5} />}

        {draft.length > 0 && tool !== 'measure' && (
          <g className="draft">
            {(tool === 'room' || tool === 'calibrate') && draft.length > 1 && <polyline points={[...draft, ...(cursor ? [cursor] : [])].map(pt).join(' ')} />}
            {last && cursor && !(tool === 'calibrate' && draft.length >= 2) && (
              <>
                <line x1={sx(last.x)} y1={sy(last.y)} x2={sx(cursor.x)} y2={sy(cursor.y)} />
                <text x={sx(cursor.x) + 14} y={sy(cursor.y) - 14} className="live">
                  {formatLength(dist(last, cursor))}
                </text>
              </>
            )}
            {draft.map((p, i) => (
              <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4} />
            ))}
          </g>
        )}

        {cursor && (tool === 'wall' || tool === 'room') && <circle className="cursor" cx={sx(cursor.x)} cy={sy(cursor.y)} r={5} />}

        <g className="scalebar" transform={`translate(16 ${size.h - 20})`}>
          <line x1={0} y1={0} x2={view.scale} y2={0} />
          <text x={view.scale + 8} y={4}>
            1 m
          </text>
        </g>
      </svg>

      {tool === 'calibrate' && (
        <form
          className="draft-bar"
          onSubmit={(e) => {
            e.preventDefault()
            const cm = Number(calibCm.replace(',', '.'))
            if (draft.length < 2 || !Number.isFinite(cm) || cm <= 0) return
            dispatch(calibrateUnderlay(floor.id, draft[0], draft[1], cm / 100))
            setDraft([])
            setCalibCm('')
            setTool('select')
          }}
        >
          {draft.length < 2 ? (
            <span>Maßstab: zwei Punkte mit bekanntem Abstand antippen ({draft.length}/2)</span>
          ) : (
            <label className="unit">
              Echte Länge
              <input autoFocus inputMode="decimal" value={calibCm} onChange={(e) => setCalibCm(e.target.value)} placeholder="z. B. 450" aria-label="Echte Länge in cm" />
              cm
            </label>
          )}
          {draft.length >= 2 && (
            <button type="submit" className="primary small">
              Übernehmen
            </button>
          )}
          <button type="button" className="small" onClick={() => (draft.length ? setDraft([]) : setTool('select'))}>
            {draft.length ? 'Neu' : 'Abbrechen'}
          </button>
        </form>
      )}

      {tool === 'underlay' && (
        <div className="draft-bar">
          <span>Vorlage verschieben: Bild ziehen</span>
          <button type="button" className="primary small" onClick={() => setTool('select')}>
            Fertig
          </button>
        </div>
      )}

      {tool === 'measure' && (
        <div className="draft-bar measure-bar" aria-live="polite">
          {draft.length === 0 ? (
            <span>Messen: Startpunkt antippen</span>
          ) : (
            <span>
              Gesamt <strong>{formatLength(pathLength(draft))}</strong>
              {draft.length > 2 ? ` · ${draft.length - 1} Strecken` : ''}
            </span>
          )}
          {draft.length > 0 && (
            <button type="button" className="small" onClick={() => setDraft([])}>
              Neu
            </button>
          )}
          <button type="button" className="primary small" onClick={() => setTool('select')}>
            Fertig
          </button>
        </div>
      )}

      {tool === 'switch' && (
        <div className="draft-bar">
          <div className="seg" role="group" aria-label="Schalterart">
            {SWITCH_KINDS.map((k) => (
              <button key={k} type="button" className={switchKind === k ? 'on' : ''} onClick={() => setSwitchKind(k)}>
                {SWITCH_LABEL[k]}
              </button>
            ))}
          </div>
          <span>auf eine Wand tippen</span>
          <button type="button" className="primary small" onClick={() => setTool('select')}>
            Fertig
          </button>
        </div>
      )}

      {draft.length > 0 && tool !== 'calibrate' && tool !== 'measure' && (
        <div className="draft-bar">
          <span>{tool === 'wall' ? 'Wandkette' : `${draft.length} Ecken`}</span>
          {tool === 'room' && (
            <button type="button" className="primary small" disabled={draft.length < 3} onClick={finishDraft}>
              Raum schließen
            </button>
          )}
          <button type="button" className="small" onClick={() => setDraft([])}>
            {tool === 'wall' ? 'Fertig' : 'Abbrechen'}
          </button>
        </div>
      )}

      <div className="zoom" role="group" aria-label="Zoom">
        <button type="button" onClick={() => zoom(1.25)} aria-label="Hineinzoomen">
          +
        </button>
        <button type="button" onClick={() => zoom(0.8)} aria-label="Herauszoomen">
          −
        </button>
        <button type="button" onClick={() => {
            userMoved.current = false
            setView(fitView(floor, size.w, size.h))
          }} aria-label="Grundriss einpassen" title="Einpassen">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </button>
      </div>
    </div>
  )
}
