import { updateFixture } from '../../core/commands'
import { describeState, isActive } from '../../core/devices'
import { demoDevice, fixturePose, isSwitch, MOUNT_HEIGHT, nearestWindow, SWITCH_KINDS, SWITCH_LABEL, windowsOfRoom, type SwitchKind } from '../../core/fixtures'
import type { Fixture, Floor } from '../../core/model'
import { providerLabel } from '../../app/devices'
import { CmInput } from '../../app/CmInput'
import { Icon } from '../../app/icons'
import { useStore } from '../../app/store'
import { DeviceControl } from './DeviceControl'
import { DeviceLinkPicker } from './HaPanel'
import { useFixtureState } from './useFixtureState'

const KIND_ICON: Record<SwitchKind, string> = { switch: 'bulb', blind: 'blind', socket: 'socket', panel: 'panel', heater: 'heater', ac: 'ac', contact: 'contact', smoke: 'smoke', motion: 'motion' }
const KIND_NOUN: Record<SwitchKind, string> = {
  switch: 'der Schalter',
  blind: 'der Schalter',
  socket: 'die Steckdose',
  panel: 'das Panel',
  heater: 'der Heizkörper',
  ac: 'die Klimaanlage',
  contact: 'der Fensterkontakt',
  smoke: 'der Rauchmelder',
  motion: 'der Bewegungsmelder',
}

/** Schalter ausgewählt: oben die kleine Steueranzeige, darunter Verwalten (Name, Art, Raum, Fenster, Höhe, Gerät). */
export function FixturePanel({ floor, fixture: f, onDelete }: { floor: Floor; fixture: Fixture; onDelete: () => void }) {
  const dispatch = useStore((s) => s.dispatch)
  const s = useFixtureState(f)
  const openSheet = useStore((s) => s.openDeviceSheet)
  const setHubOpen = useStore((s) => s.setHubOpen)
  const set = (patch: Parameters<typeof updateFixture>[2]) => dispatch(updateFixture(floor.id, f.id, patch))
  const kind: SwitchKind = isSwitch(f) ? f.kind : 'switch'
  const nearest = (roomId: string | undefined) => {
    const w = roomId ? nearestWindow(floor, roomId, fixturePose(floor, f).point) : undefined
    return w ? [w.id] : []
  }
  const room = floor.rooms.find((r) => r.id === f.roomId)
  const lit = s?.kind !== 'cover' && isActive(s)
  const climate = kind === 'heater' || kind === 'ac'
  const sensor = kind === 'contact' || kind === 'smoke' || kind === 'motion'

  // Fensterliste mit Raumnamen, die Fenster des eigenen Raums zuerst
  const windowRoom = new Map<string, string>()
  for (const r of floor.rooms) for (const o of windowsOfRoom(floor, r.id)) if (!windowRoom.has(o.id)) windowRoom.set(o.id, r.name)
  const own = new Set(room ? windowsOfRoom(floor, room.id).map((o) => o.id) : [])
  const windows = floor.openings.filter((o) => o.kind === 'window').sort((a, b) => Number(own.has(b.id)) - Number(own.has(a.id)))
  const targets = new Set(f.targets ?? [])

  const changeKind = (k: SwitchKind) => {
    if (k === kind) return
    const old = SWITCH_LABEL[kind]
    const name = f.name.startsWith(old) ? SWITCH_LABEL[k] + f.name.slice(old.length) : f.name
    set({ kind: k, name, device: demoDevice(k, f.id), targets: k === 'blind' || k === 'contact' ? nearest(room?.id) : undefined, dimmable: k === 'switch' ? true : undefined, mountHeight: MOUNT_HEIGHT[k] })
  }

  return (
    <section className="inspector fixture">
      <div className={`device-card ${kind}${lit ? ' lit' : ''}`}>
        <header>
          <span className="badge">
            <Icon name={KIND_ICON[kind]} size={22} />
          </span>
          <span>
            <h2>{f.name}</h2>
            <small>{[room?.name ?? 'Kein Raum', kind === 'panel' ? 'Wandtablet' : describeState(s)].join(' · ')}</small>
          </span>
        </header>
        {kind === 'panel' ? (
          <button type="button" className="primary" onClick={() => setHubOpen(true)}>
            <Icon name="hub" size={18} /> Hauszentrale öffnen
          </button>
        ) : (
          <>
            <DeviceControl fixture={f} />
            {!sensor && (
              <button type="button" className="small options-btn" onClick={() => openSheet(floor.id, f.id)}>
                <Icon name="clock" size={16} /> {climate ? 'Temperatur, Timer und Zeitplan' : 'Timer und Zeitplan'}
              </button>
            )}
          </>
        )}
      </div>

      <h3>Verwalten</h3>
      <label className="field">
        <span>Name</span>
        <input key={f.id + f.name} defaultValue={f.name} onBlur={(e) => e.target.value.trim() && e.target.value !== f.name && set({ name: e.target.value.trim() })} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
      </label>
      <div className="seg" role="group" aria-label="Art">
        {SWITCH_KINDS.map((k) => (
          <button key={k} type="button" className={kind === k ? 'on' : ''} onClick={() => changeKind(k)}>
            {SWITCH_LABEL[k]}
          </button>
        ))}
      </div>
      <label className="field">
        <span>{kind === 'switch' ? 'Schaltet das Licht in' : 'Raum'}</span>
        <select
          value={f.roomId ?? ''}
          onChange={(e) => {
            const roomId = e.target.value || undefined
            set({ roomId, ...(kind === 'blind' || kind === 'contact' ? { targets: nearest(roomId) } : {}) })
          }}
        >
          <option value="">Kein Raum</option>
          {floor.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      {kind === 'switch' && (
        <label className="check">
          <input type="checkbox" checked={f.dimmable !== false} onChange={(e) => set({ dimmable: e.target.checked })} /> Dimmbar
        </label>
      )}
      {(kind === 'blind' || kind === 'contact') && (
        <fieldset className="windows">
          <legend>{kind === 'blind' ? 'Steuert diese Fenster' : 'Überwacht dieses Fenster'}</legend>
          {windows.length === 0 && <p className="hint">Auf dieser Etage gibt es noch keine Fenster.</p>}
          {windows.map((o) => (
            <label key={o.id} className="check">
              <input
                type="checkbox"
                checked={targets.has(o.id)}
                onChange={(e) => {
                  const next = new Set(targets)
                  if (e.target.checked) next.add(o.id)
                  else next.delete(o.id)
                  set({ targets: windows.filter((w) => next.has(w.id)).map((w) => w.id) })
                }}
              />
              Fenster {Math.round(o.width * 100)} cm{windowRoom.has(o.id) ? ` · ${windowRoom.get(o.id)}` : ''}
            </label>
          ))}
        </fieldset>
      )}
      <DeviceLinkPicker floorId={floor.id} fixture={f} />
      <CmInput key={`h-${f.id}-${f.mountHeight}`} label="Montagehöhe" value={f.mountHeight} min={10} onCommit={(m) => set({ mountHeight: Math.min(m, 2.4) })} />
      <dl className="device-info">
        <dt>Gerät</dt>
        <dd>
          {providerLabel(f)}
          {f.device && <code>{f.device.ref}</code>}
        </dd>
      </dl>
      <p className="hint">Im Plan lässt sich {KIND_NOUN[kind]} entlang der Wand ziehen. {climate ? 'Tippen öffnet den Drehregler für die Temperatur.' : sensor ? 'Tippen zeigt den Zustand des Melders.' : 'Tippen schaltet, Doppeltippen oder langes Drücken öffnet die Optionen.'} Echte Geräte (z. B. Home Assistant) kommen über einen eigenen Adapter dazu, mit Zugriff nur auf die freigegebenen Geräte.</p>
      <button type="button" className="danger" onClick={onDelete}>
        <Icon name="trash" size={18} /> {SWITCH_LABEL[kind]} entfernen
      </button>
    </section>
  )
}
