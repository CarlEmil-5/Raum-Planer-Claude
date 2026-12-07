import { useState } from 'react'
import { addFurniture, renameRoom, setWallLength, updateFurniture, updateOpening, updateWall } from '../core/commands'
import { dist, formatArea, polygonArea } from '../core/geometry'
import { newId, type Floor } from '../core/model'
import { FitPanel } from '../features/fit-check/FitPanel'
import { UnderlayPanel } from '../features/underlay/UnderlayPanel'
import { Icon } from './icons'
import { useStore } from './store'

/** Eingabe in cm, die erst bei Enter oder Verlassen übernommen wird. Neu gesetzt über den key, wenn sich der Wert ändert. */
function CmInput({ label, value, onCommit, min = 1 }: { label: string; value: number; onCommit: (m: number) => void; min?: number }) {
  const cm = Math.round(value * 1000) / 10
  const [text, setText] = useState(String(cm))
  const commit = () => {
    const n = Number(text.replace(',', '.'))
    if (Number.isFinite(n) && n >= min) onCommit(n / 100)
    else setText(String(cm))
  }
  return (
    <label className="field">
      <span>{label}</span>
      <span className="unit">
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        />
        cm
      </span>
    </label>
  )
}

export function Inspector({ floor }: { floor: Floor }) {
  const selection = useStore((s) => s.selection)
  const dispatch = useStore((s) => s.dispatch)
  const deleteSelection = useStore((s) => s.deleteSelection)

  if (!selection) {
    const area = floor.rooms.reduce((s, r) => s + polygonArea(r.polygon), 0)
    return (
      <section className="inspector">
        <h2>{floor.name}</h2>
        <dl>
          <dt>Räume</dt>
          <dd>{floor.rooms.length}</dd>
          <dt>Wände</dt>
          <dd>{floor.walls.length}</dd>
          <dt>Möbel</dt>
          <dd>{floor.furniture.length}</dd>
          <dt>Türen und Fenster</dt>
          <dd>{floor.openings.length}</dd>
          <dt>Wohnfläche</dt>
          <dd>{formatArea(area)}</dd>
        </dl>
        <p className="hint">Tippe eine Wand, einen Raum, eine Tür oder ein Möbel an, um Maße und Namen zu ändern.</p>
        <FitPanel floor={floor} />
        <UnderlayPanel floor={floor} />
      </section>
    )
  }

  if (selection.kind === 'wall') {
    const w = floor.walls.find((x) => x.id === selection.id)
    if (!w) return null
    return (
      <section className="inspector">
        <h2>Wand</h2>
        <CmInput key={`Länge (nachgemessen)-${w.id}-${dist(w.a, w.b)}`} label="Länge (nachgemessen)" value={dist(w.a, w.b)} onCommit={(m) => dispatch(setWallLength(floor.id, w.id, m))} />
        <CmInput key={`Stärke-${w.id}-${w.thickness}`} label="Stärke" value={w.thickness} onCommit={(m) => dispatch(updateWall(floor.id, w.id, { thickness: m }))} />
        <CmInput key={`Höhe-${w.id}-${w.height}`} label="Höhe" value={w.height} onCommit={(m) => dispatch(updateWall(floor.id, w.id, { height: m }))} />
        <button type="button" className="danger" onClick={deleteSelection}>
          <Icon name="trash" size={18} /> Wand löschen
        </button>
      </section>
    )
  }

  if (selection.kind === 'room') {
    const r = floor.rooms.find((x) => x.id === selection.id)
    if (!r) return null
    return (
      <section className="inspector">
        <h2>Raum</h2>
        <label className="field">
          <span>Name</span>
          <input key={r.id} defaultValue={r.name} onBlur={(e) => e.target.value.trim() && e.target.value !== r.name && dispatch(renameRoom(floor.id, r.id, e.target.value.trim()))} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
        </label>
        <dl>
          <dt>Fläche</dt>
          <dd>{formatArea(polygonArea(r.polygon))}</dd>
          <dt>Ecken</dt>
          <dd>{r.polygon.length}</dd>
        </dl>
        <button type="button" className="danger" onClick={deleteSelection}>
          <Icon name="trash" size={18} /> Raum löschen
        </button>
      </section>
    )
  }
  if (selection.kind === 'opening') {
    const o = floor.openings.find((x) => x.id === selection.id)
    if (!o) return null
    const title = o.kind === 'door' ? 'Tür' : o.kind === 'window' ? 'Fenster' : 'Durchgang'
    const k = (n: string, v: number) => `${n}-${o.id}-${v}`
    return (
      <section className="inspector">
        <h2>{title}</h2>
        <div className="seg" role="group" aria-label="Art">
          {(['door', 'window', 'opening'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className={o.kind === kind ? 'on' : ''}
              onClick={() => dispatch(updateOpening(floor.id, o.id, { kind, sill: kind === 'window' ? (o.sill || 0.9) : 0 }))}
            >
              {kind === 'door' ? 'Tür' : kind === 'window' ? 'Fenster' : 'Durchgang'}
            </button>
          ))}
        </div>
        <CmInput key={k('b', o.width)} label="Breite" value={o.width} onCommit={(m) => dispatch(updateOpening(floor.id, o.id, { width: m }))} />
        <CmInput key={k('h', o.height)} label="Höhe" value={o.height} onCommit={(m) => dispatch(updateOpening(floor.id, o.id, { height: m }))} />
        {o.kind === 'window' && <CmInput key={k('s', o.sill)} label="Brüstungshöhe" value={o.sill} min={0} onCommit={(m) => dispatch(updateOpening(floor.id, o.id, { sill: m }))} />}
        <CmInput key={k('o', o.offset)} label="Abstand Wandanfang bis Kante" value={o.offset - o.width / 2} min={0} onCommit={(m) => dispatch(updateOpening(floor.id, o.id, { offset: m + o.width / 2 }))} />
        <p className="hint">Im Plan lässt sich die Öffnung entlang der Wand ziehen.</p>
        <FitPanel floor={floor} openingId={o.id} />
        <button type="button" className="danger" onClick={deleteSelection}>
          <Icon name="trash" size={18} /> {title} entfernen
        </button>
      </section>
    )
  }

  if (selection.kind === 'furniture') {
    const f = floor.furniture.find((x) => x.id === selection.id)
    if (!f) return null
    const set = (patch: Parameters<typeof updateFurniture>[2]) => dispatch(updateFurniture(floor.id, f.id, patch))
    const k = (n: string, v: number) => `${n}-${f.id}-${v}`
    const rot = (d: number) => set({ rotation: (((f.rotation + d) % 360) + 360) % 360 })
    return (
      <section className="inspector">
        <FitPanel floor={floor} furnitureId={f.id} />
        <label className="field">
          <span>Name</span>
          <input key={f.id + f.name} defaultValue={f.name} onBlur={(e) => e.target.value.trim() && e.target.value !== f.name && set({ name: e.target.value.trim() })} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
        </label>
        <div className="grid3">
          <CmInput key={k('w', f.size.w)} label="Breite" value={f.size.w} onCommit={(m) => set({ size: { ...f.size, w: m } })} />
          <CmInput key={k('d', f.size.d)} label="Tiefe" value={f.size.d} onCommit={(m) => set({ size: { ...f.size, d: m } })} />
          <CmInput key={k('h', f.size.h)} label="Höhe" value={f.size.h} onCommit={(m) => set({ size: { ...f.size, h: m } })} />
        </div>
        <div className="field">
          <span>Drehung: {Math.round(f.rotation)}°</span>
          <div className="row">
            <button type="button" onClick={() => rot(-90)} aria-label="90 Grad nach links drehen">
              <Icon name="rotl" size={18} /> 90°
            </button>
            <button type="button" onClick={() => rot(-15)}>−15°</button>
            <button type="button" onClick={() => rot(15)}>+15°</button>
            <button type="button" onClick={() => rot(90)} aria-label="90 Grad nach rechts drehen">
              90° <Icon name="rotr" size={18} />
            </button>
          </div>
        </div>
        <label className="field">
          <span>Notiz (z. B. Link oder Preis)</span>
          <textarea key={f.id + f.note} defaultValue={f.note} rows={2} onBlur={(e) => e.target.value !== f.note && set({ note: e.target.value })} />
        </label>
        <p className="hint">Im Plan ziehen zum Verschieben, Pfeiltasten verschieben um 1 cm, mit Umschalt um 10 cm.</p>
        <div className="row">
          <button
            type="button"
            onClick={() => {
              const id = newId()
              const { id: _old, ...rest } = f
              void _old
              dispatch(addFurniture(floor.id, { ...rest, position: { x: f.position.x + 0.3, y: f.position.y + 0.3 } }, id))
              useStore.getState().select({ kind: 'furniture', id })
            }}
          >
            <Icon name="copy" size={18} /> Duplizieren
          </button>
          <button type="button" className="danger" onClick={deleteSelection}>
            <Icon name="trash" size={18} /> Löschen
          </button>
        </div>
      </section>
    )
  }
  return null
}
