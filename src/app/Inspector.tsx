import { useState } from 'react'
import { renameRoom, setWallLength, updateWall } from '../core/commands'
import { dist, formatArea, polygonArea } from '../core/geometry'
import type { Floor } from '../core/model'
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
      <aside className="inspector">
        <h2>{floor.name}</h2>
        <dl>
          <dt>Räume</dt>
          <dd>{floor.rooms.length}</dd>
          <dt>Wände</dt>
          <dd>{floor.walls.length}</dd>
          <dt>Fläche</dt>
          <dd>{formatArea(area)}</dd>
        </dl>
        <p className="hint">Wähle eine Wand oder einen Raum, um Maße und Namen zu ändern.</p>
      </aside>
    )
  }

  if (selection.kind === 'wall') {
    const w = floor.walls.find((x) => x.id === selection.id)
    if (!w) return null
    return (
      <aside className="inspector">
        <h2>Wand</h2>
        <CmInput key={`Länge (nachgemessen)-${w.id}-${dist(w.a, w.b)}`} label="Länge (nachgemessen)" value={dist(w.a, w.b)} onCommit={(m) => dispatch(setWallLength(floor.id, w.id, m))} />
        <CmInput key={`Stärke-${w.id}-${w.thickness}`} label="Stärke" value={w.thickness} onCommit={(m) => dispatch(updateWall(floor.id, w.id, { thickness: m }))} />
        <CmInput key={`Höhe-${w.id}-${w.height}`} label="Höhe" value={w.height} onCommit={(m) => dispatch(updateWall(floor.id, w.id, { height: m }))} />
        <button type="button" className="danger" onClick={deleteSelection}>
          Wand löschen
        </button>
      </aside>
    )
  }

  if (selection.kind === 'room') {
    const r = floor.rooms.find((x) => x.id === selection.id)
    if (!r) return null
    return (
      <aside className="inspector">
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
          Raum löschen
        </button>
      </aside>
    )
  }
  return null
}
