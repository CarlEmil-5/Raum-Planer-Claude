import { useEffect, useMemo, useRef, useState } from 'react'
import { addRectRoom } from '../../core/commands'
import { bounds, formatArea, formatLength } from '../../core/geometry'
import { newId, type Floor, type Vec2 } from '../../core/model'
import { measureFloor } from '../../core/photo'
import { useStore } from '../../app/store'

const LABELS = ['A', 'B', 'C', 'D']

/**
 * Raum aus einem normalen Raumfoto vermessen: vier Bodenecken antippen, eine bekannte Länge eingeben.
 * Das Foto verlässt das Gerät nicht.
 */
export function RoomFromPhoto({ floor, onClose }: { floor: Floor; onClose: () => void }) {
  const dispatch = useStore((s) => s.dispatch)
  const select = useStore((s) => s.select)
  const input = useRef<HTMLInputElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [img, setImg] = useState<{ url: string; w: number; h: number } | null>(null)
  const [pts, setPts] = useState<Vec2[]>([])
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [e1, setE1] = useState('')
  const [e2, setE2] = useState('')
  const [name, setName] = useState(`Raum ${floor.rooms.length + 1}`)

  useEffect(
    () => () => {
      if (img) URL.revokeObjectURL(img.url)
    },
    [img],
  )

  const pick = (file: File | undefined) => {
    if (!file) return
    const url = URL.createObjectURL(file)
    const el = new Image()
    el.onload = () => {
      setImg({ url, w: el.naturalWidth, h: el.naturalHeight })
      setPts([])
    }
    el.src = url
  }

  const toImage = (e: React.PointerEvent): Vec2 | null => {
    const svg = svgRef.current
    const m = svg?.getScreenCTM()
    if (!svg || !m) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }
  // Fangradius in Bildpixeln für etwa 28 Bildschirmpixel
  const grab = () => {
    const svg = svgRef.current
    const r = svg?.getBoundingClientRect()
    if (!img || !r) return 40
    return 28 * Math.max(img.w / r.width, img.h / r.height)
  }

  const onDown = (e: React.PointerEvent) => {
    const p = toImage(e)
    if (!p || !img) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    const near = pts.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < grab())
    if (near >= 0) setDragIdx(near)
    else if (pts.length < 4) {
      setPts([...pts, p])
      setDragIdx(pts.length)
    }
  }
  const onMove = (e: React.PointerEvent) => {
    if (dragIdx === null || !img) return
    const p = toImage(e)
    if (!p) return
    const c = { x: Math.min(img.w, Math.max(0, p.x)), y: Math.min(img.h, Math.max(0, p.y)) }
    setPts(pts.map((q, i) => (i === dragIdx ? c : q)))
  }

  const cm = (t: string) => {
    const n = Number(t.replace(',', '.'))
    return Number.isFinite(n) && n > 0 ? n / 100 : undefined
  }
  const result = useMemo(() => {
    const l1 = cm(e1)
    if (!img || pts.length !== 4 || !l1) return null
    return measureFloor(pts, { w: img.w, h: img.h }, l1, cm(e2))
  }, [img, pts, e1, e2])

  const insert = () => {
    if (!result) return
    // Neben den bestehenden Grundriss legen, damit nichts überlappt; verschieben geht danach per Ecken
    const b = bounds(floor.walls.flatMap((w) => [w.a, w.b]))
    const origin = b ? { x: Math.round((b.max.x + 1) * 20) / 20, y: Math.round(b.min.y * 20) / 20 } : { x: 0, y: 0 }
    const id = newId()
    const round = (m: number) => Math.round(m * 100) / 100
    dispatch(addRectRoom(floor.id, name.trim() || 'Raum', origin, round(result.width), round(result.depth), id))
    select({ kind: 'room', id })
    onClose()
  }

  const r = img ? Math.max(img.w, img.h) * 0.012 : 10
  const sw = img ? Math.max(img.w, img.h) * 0.004 : 3
  const step = pts.length < 4 ? `Tippe Bodenecke ${LABELS[pts.length]} an${pts.length === 0 ? ' (am besten eine Ecke an der Wand, deren Länge du kennst)' : ''}.` : 'Ecken lassen sich noch verschieben. Jetzt die Länge der Kante A–B eingeben.'

  return (
    <div className="photo-modal" role="dialog" aria-modal="true" aria-label="Raum aus Foto vermessen">
      <header>
        <h2>Raum aus Foto vermessen</h2>
        <button type="button" onClick={onClose}>
          Schließen
        </button>
      </header>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <div className="photo-body">
        <div className="photo-stage">
          {!img ? (
            <div className="photo-empty">
              <p>Fotografiere den Raum schräg von einer Ecke aus, sodass alle vier Bodenecken zu sehen sind. Verdeckte Ecken kannst du an der Linie zwischen Wand und Boden abschätzen.</p>
              <button type="button" className="primary" onClick={() => input.current?.click()}>
                Foto aufnehmen oder wählen
              </button>
            </div>
          ) : (
            <svg ref={svgRef} viewBox={`0 0 ${img.w} ${img.h}`} preserveAspectRatio="xMidYMid meet" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => setDragIdx(null)} onPointerCancel={() => setDragIdx(null)}>
              <image href={img.url} width={img.w} height={img.h} />
              {pts.length > 1 && <polygon className="quad" points={pts.map((p) => `${p.x},${p.y}`).join(' ')} strokeWidth={sw} />}
              {pts.length > 1 && <line className="edge1" x1={pts[0].x} y1={pts[0].y} x2={pts[1].x} y2={pts[1].y} strokeWidth={sw * 2} />}
              {pts.map((p, i) => (
                <g key={i}>
                  <circle className="corner" cx={p.x} cy={p.y} r={r} strokeWidth={sw} />
                  <text x={p.x} y={p.y - r * 1.6} fontSize={r * 1.8} className="corner-label">
                    {LABELS[i]}
                  </text>
                </g>
              ))}
            </svg>
          )}
        </div>
        <aside className="photo-panel">
          <p className="hint">{img ? step : 'Das Foto bleibt auf deinem Gerät und wird nur zur Vermessung genutzt.'}</p>
          <label className="field">
            <span>Länge Kante A–B (nachgemessen)</span>
            <span className="unit">
              <input inputMode="decimal" value={e1} onChange={(e) => setE1(e.target.value)} placeholder="z. B. 420" />
              cm
            </span>
          </label>
          <label className="field">
            <span>Länge Kante B–C (optional, macht es genauer)</span>
            <span className="unit">
              <input inputMode="decimal" value={e2} onChange={(e) => setE2(e.target.value)} placeholder="wird sonst geschätzt" />
              cm
            </span>
          </label>
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {result ? (
            <dl className="result">
              <dt>Breite (A–B)</dt>
              <dd>{formatLength(result.width)}</dd>
              <dt>Tiefe (B–C){result.estimated ? ', geschätzt' : ''}</dt>
              <dd>{formatLength(result.depth)}</dd>
              <dt>Fläche</dt>
              <dd>{formatArea(result.width * result.depth)}</dd>
            </dl>
          ) : (
            img && pts.length === 4 && cm(e1) && <p className="error">Aus diesen Ecken lässt sich die Tiefe nicht sicher schätzen. Bitte die Kante B–C nachmessen und eintragen oder die Ecken prüfen.</p>
          )}
          {result?.estimated && <p className="hint">Geschätzte Maße sind meist auf wenige Prozent genau. Für exakte Pläne die zweite Kante nachmessen.</p>}
          <div className="row">
            {img && (
              <button type="button" onClick={() => (pts.length ? setPts([]) : input.current?.click())}>
                {pts.length ? 'Ecken neu setzen' : 'Anderes Foto'}
              </button>
            )}
            <button type="button" className="primary" disabled={!result} onClick={insert}>
              Raum einfügen
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}
