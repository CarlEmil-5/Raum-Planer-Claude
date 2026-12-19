import { updateFloorProps, updateRoom } from '../../core/commands'
import type { Floor, FloorSurface, Room } from '../../core/model'
import { useStore } from '../../app/store'
import { PAINTS } from './paints'


const SURFACES: { id: FloorSurface | ''; label: string }[] = [
  { id: '', label: 'Automatisch' },
  { id: 'wood', label: 'Dielen' },
  { id: 'tiles', label: 'Fliesen' },
  { id: 'carpet', label: 'Teppich' },
  { id: 'stone', label: 'Steinplatten' },
  { id: 'deck', label: 'Holzdeck' },
  { id: 'grass', label: 'Rasen' },
]

function Swatches({ value, onPick, label }: { value: string | undefined; onPick: (c: string | undefined) => void; label: string }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="swatches" role="radiogroup" aria-label={label}>
        <button type="button" role="radio" aria-checked={!value} className={`swatch none${!value ? ' on' : ''}`} onClick={() => onPick(undefined)} title="Standard">
          <span aria-hidden="true">–</span>
        </button>
        {PAINTS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={value === c} className={`swatch${value === c ? ' on' : ''}`} style={{ background: c }} onClick={() => onPick(c)} title={c} aria-label={`Farbe ${c}`} />
        ))}
      </div>
    </div>
  )
}

/** Gestaltung eines Raums: Wandfarbe, Boden, Außenbereich, Satteldach und Sternenhimmel */
export function RoomStyle({ floor, room }: { floor: Floor; room: Room }) {
  const dispatch = useStore((s) => s.dispatch)
  const set = (patch: Partial<Omit<Room, 'id'>>) => dispatch(updateRoom(floor.id, room.id, patch))
  return (
    <div className="room-style">
      <Swatches label={room.outdoor ? 'Farbe der Mauern' : 'Wandfarbe'} value={room.color} onPick={(color) => set({ color })} />
      <label className="field">
        <span>Boden</span>
        <select value={room.surface ?? ''} onChange={(e) => set({ surface: (e.target.value || undefined) as FloorSurface | undefined })}>
          {SURFACES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={Boolean(room.outdoor)} onChange={(e) => set({ outdoor: e.target.checked || undefined })} /> Außenbereich (ohne Decke)
      </label>
      {!room.outdoor && (
        <>
          <label className="check">
            <input type="checkbox" checked={room.ceiling === 'stars'} onChange={(e) => set({ ceiling: e.target.checked ? 'stars' : undefined })} /> Sternenhimmel an der Decke
          </label>
          <label className="check">
            <input type="checkbox" checked={Boolean(room.roof)} onChange={(e) => set({ roof: e.target.checked ? { color: room.roof?.color ?? '#e05a4f' } : undefined })} /> Satteldach über dem Raum
          </label>
          {room.roof && <Swatches label="Dachfarbe" value={room.roof.color} onPick={(color) => set({ roof: { color: color ?? '#e05a4f' } })} />}
        </>
      )}
    </div>
  )
}

/** Fassadenfarbe der Etage (Außenseiten der Wände) */
export function FacadeStyle({ floor }: { floor: Floor }) {
  const dispatch = useStore((s) => s.dispatch)
  return <Swatches label="Fassadenfarbe" value={floor.facade} onPick={(facade) => dispatch(updateFloorProps(floor.id, { facade }))} />
}
