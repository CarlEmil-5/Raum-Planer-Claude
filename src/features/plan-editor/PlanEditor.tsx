import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addRoom, addWall } from '../../core/commands'
import {
  centroid,
  dist,
  distToSegment,
  formatArea,
  formatLength,
  pointInPolygon,
  polygonArea,
  snapAngle,
  snapToGrid,
  snapToPoints,
} from '../../core/geometry'
import type { Floor, Vec2 } from '../../core/model'
import { useStore } from '../../app/store'

/** Rasterweite für das Einrasten in m (5 cm) */
const GRID_SNAP = 0.05
/** Fang-Toleranz in Bildschirmpixeln */
const SNAP_PX = 12
const HIT_PX = 8

interface View {
  /** Pixel pro Meter */
  scale: number
  /** Verschiebung in Pixeln */
  ox: number
  oy: number
}

export function PlanEditor({ floor }: { floor: Floor }) {
  const tool = useStore((s) => s.tool)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)
  const dispatch = useStore((s) => s.dispatch)

  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [view, setView] = useState<View>({ scale: 60, ox: 80, oy: 80 })
  // Angefangene Zeichnung, gültig nur für das Werkzeug und die Etage, in der sie begonnen wurde
  const [draftState, setDraftState] = useState<{ key: string; pts: Vec2[] }>({ key: '', pts: [] })
  const draftKey = `${tool}|${floor.id}`
  const draft = useMemo(() => (draftState.key === draftKey ? draftState.pts : []), [draftState, draftKey])
  const setDraft = (pts: Vec2[]) => setDraftState({ key: draftKey, pts })
  const [cursor, setCursor] = useState<Vec2 | null>(null)
  const pan = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const spaceDown = useRef(false)

  // Größe des Zeichenbereichs verfolgen
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const toWorld = useCallback(
    (clientX: number, clientY: number): Vec2 => {
      const r = svgRef.current!.getBoundingClientRect()
      return { x: (clientX - r.left - view.ox) / view.scale, y: (clientY - r.top - view.oy) / view.scale }
    },
    [view],
  )
  const sx = (x: number) => x * view.scale + view.ox
  const sy = (y: number) => y * view.scale + view.oy

  const snapPoints = useMemo(() => {
    const pts: Vec2[] = []
    for (const w of floor.walls) pts.push(w.a, w.b)
    for (const r of floor.rooms) pts.push(...r.polygon)
    pts.push(...draft)
    return pts
  }, [floor, draft])

  /** Fang: erst an vorhandene Punkte, sonst Winkel (ohne Alt) und Raster. */
  const snap = (raw: Vec2, alt: boolean): Vec2 => {
    const hit = snapToPoints(raw, snapPoints, SNAP_PX / view.scale)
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

  const hitTest = (p: Vec2) => {
    const tol = HIT_PX / view.scale
    for (const w of floor.walls) if (distToSegment(p, w.a, w.b) <= Math.max(tol, w.thickness / 2)) return { kind: 'wall' as const, id: w.id }
    for (const r of [...floor.rooms].reverse()) if (pointInPolygon(p, r.polygon)) return { kind: 'room' as const, id: r.id }
    return null
  }

  const onPointerDown = (e: React.PointerEvent) => {
    const isPan = e.button === 1 || spaceDown.current || (tool === 'select' && e.button === 0 && !hitTest(toWorld(e.clientX, e.clientY)))
    if (isPan) {
      pan.current = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy }
      ;(e.target as Element).setPointerCapture?.(e.pointerId)
      if (tool === 'select' && e.button === 0) select(null)
      return
    }
    if (e.button !== 0) return
    const raw = toWorld(e.clientX, e.clientY)
    if (tool === 'select') {
      select(hitTest(raw))
      return
    }
    const p = snap(raw, e.altKey)
    if (tool === 'wall') {
      const last = draft.at(-1)
      if (last && dist(last, p) < 0.01) {
        setDraft([]) // Doppelklick auf denselben Punkt beendet die Wandkette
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

  const onPointerMove = (e: React.PointerEvent) => {
    if (pan.current) {
      const s = pan.current
      setView((v) => ({ ...v, ox: s.ox + e.clientX - s.x, oy: s.oy + e.clientY - s.y }))
      return
    }
    const raw = toWorld(e.clientX, e.clientY)
    setCursor(tool === 'select' ? raw : snap(raw, e.altKey))
  }

  const onPointerUp = () => {
    pan.current = null
  }

  // Zoomen um den Mauszeiger (auch Trackpad-Pinch, der als Wheel mit ctrlKey ankommt)
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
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
        const scale = Math.min(400, Math.max(8, v.scale * factor))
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
      if ((e.target as HTMLElement).closest('input, textarea')) return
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

  // Raster: 10-cm-Linien ab genügend Zoom, Meterlinien immer
  const grid = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = []
    const x0 = Math.floor(-view.ox / view.scale)
    const x1 = Math.ceil((size.w - view.ox) / view.scale)
    const y0 = Math.floor(-view.oy / view.scale)
    const y1 = Math.ceil((size.h - view.oy) / view.scale)
    const step = view.scale >= 120 ? 0.1 : view.scale >= 30 ? 0.5 : 1
    for (let x = x0; x <= x1; x += step) {
      const major = Math.abs(x - Math.round(x)) < 1e-6
      lines.push({ x1: x, y1: y0, x2: x, y2: y1, major })
    }
    for (let y = y0; y <= y1; y += step) {
      const major = Math.abs(y - Math.round(y)) < 1e-6
      lines.push({ x1: x0, y1: y, x2: x1, y2: y, major })
    }
    return lines
  }, [view, size])

  const last = draft.at(-1)
  const isSel = (kind: string, id: string) => selection?.kind === kind && selection.id === id

  const zoom = (factor: number) =>
    setView((v) => {
      const scale = Math.min(400, Math.max(8, v.scale * factor))
      const k = scale / v.scale
      const cx = size.w / 2
      const cy = size.h / 2
      return { scale, ox: cx - (cx - v.ox) * k, oy: cy - (cy - v.oy) * k }
    })

  return (
    <div className="plan-wrap">
    <svg
      ref={svgRef}
      className={`plan tool-${tool}`}
      role="application"
      aria-label="Grundriss-Editor"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => setCursor(null)}
      onDoubleClick={finishDraft}
    >
      <g className="grid">
        {grid.map((l, i) => (
          <line key={i} x1={sx(l.x1)} y1={sy(l.y1)} x2={sx(l.x2)} y2={sy(l.y2)} className={l.major ? 'major' : 'minor'} />
        ))}
      </g>

      <g className="rooms">
        {floor.rooms.map((r) => {
          const c = centroid(r.polygon)
          return (
            <g key={r.id} className={isSel('room', r.id) ? 'room sel' : 'room'}>
              <polygon points={r.polygon.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')} />
              <text x={sx(c.x)} y={sy(c.y) - 4} className="room-name">
                {r.name}
              </text>
              <text x={sx(c.x)} y={sy(c.y) + 14} className="room-area">
                {formatArea(polygonArea(r.polygon))}
              </text>
            </g>
          )
        })}
      </g>

      <g className="walls">
        {floor.walls.map((w) => {
          const mx = (w.a.x + w.b.x) / 2
          const my = (w.a.y + w.b.y) / 2
          const ang = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI
          const upright = ang > 90 || ang < -90 ? ang + 180 : ang
          return (
            <g key={w.id} className={isSel('wall', w.id) ? 'wall sel' : 'wall'}>
              <line x1={sx(w.a.x)} y1={sy(w.a.y)} x2={sx(w.b.x)} y2={sy(w.b.y)} strokeWidth={Math.max(3, w.thickness * view.scale)} />
              {view.scale >= 25 && (
                <text className="dim" transform={`translate(${sx(mx)} ${sy(my)}) rotate(${upright}) translate(0 -10)`}>
                  {formatLength(dist(w.a, w.b))}
                </text>
              )}
            </g>
          )
        })}
      </g>

      {draft.length > 0 && (
        <g className="draft">
          {tool === 'room' && draft.length > 1 && (
            <polyline points={[...draft, ...(cursor ? [cursor] : [])].map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')} />
          )}
          {last && cursor && (
            <>
              <line x1={sx(last.x)} y1={sy(last.y)} x2={sx(cursor.x)} y2={sy(cursor.y)} />
              <text x={sx(cursor.x) + 12} y={sy(cursor.y) - 12} className="live">
                {formatLength(dist(last, cursor))}
              </text>
            </>
          )}
          {draft.map((p, i) => (
            <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4} />
          ))}
        </g>
      )}

      {cursor && tool !== 'select' && <circle className="cursor" cx={sx(cursor.x)} cy={sy(cursor.y)} r={5} />}

      <g className="scalebar" transform={`translate(16 ${size.h - 20})`}>
        <line x1={0} y1={0} x2={view.scale} y2={0} />
        <text x={view.scale + 8} y={4}>
          1 m
        </text>
      </g>
    </svg>
    <div className="zoom" role="group" aria-label="Zoom">
      <button type="button" onClick={() => zoom(1.25)} aria-label="Hineinzoomen">+</button>
      <button type="button" onClick={() => zoom(0.8)} aria-label="Herauszoomen">−</button>
    </div>
    </div>
  )
}
