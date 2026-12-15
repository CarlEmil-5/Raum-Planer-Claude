import { useEffect } from 'react'
import { switchAll } from '../../app/devices'
import { Icon } from '../../app/icons'
import { useHome, useStore } from '../../app/store'
import { describeState, isActive } from '../../core/devices'
import { hubFloors, type HubDevice } from '../../core/hub'
import { DeviceControl } from './DeviceControl'
import { deviceIcon } from './deviceIcon'
import { useFixtureState } from './useFixtureState'

function HubRow({ d }: { d: HubDevice }) {
  const open = useStore((s) => s.openDeviceSheet)
  const s = useFixtureState(d.item)
  const lit = d.kind !== 'cover' && isActive(s)
  return (
    <li className={lit ? 'lit' : ''}>
      <button type="button" className="sw-name" onClick={() => open(d.floorId, d.item.id)} title="Optionen: Timer und Zeitplan">
        <Icon name={deviceIcon(d.item)} size={18} />
        <span>
          <strong>{d.item.name}</strong>
          <small>{describeState(s)}</small>
        </span>
      </button>
      <DeviceControl fixture={d.item} compact />
    </li>
  )
}

/**
 * Hauszentrale: alle Geräte des Hauses nach Raum, jedes einzeln schaltbar, dazu Sammelschalter.
 * Geöffnet über den festen Button unten in der Ecke oder über ein Hauspanel an der Wand.
 */
export function HomeHub() {
  const open = useStore((s) => s.hubOpen)
  const setOpen = useStore((s) => s.setHubOpen)
  const home = useHome()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  if (!open || !home) return null
  const floors = hubFloors(home)
  const all = (kinds: Parameters<typeof switchAll>[1], to: 'on' | 'off') => () => switchAll(home, kinds, to)

  return (
    <div className="sheet-backdrop" onClick={() => setOpen(false)}>
      <section className="sheet hub" role="dialog" aria-modal="true" aria-label="Hauszentrale" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <span className="badge lit">
            <Icon name="hub" size={22} />
          </span>
          <span className="sheet-title">
            <h2>Hauszentrale</h2>
            <small>{home.name} · alle Geräte</small>
          </span>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Schließen">
            <Icon name="close" />
          </button>
        </header>

        <div className="hub-actions" role="group" aria-label="Alle auf einmal">
          <button type="button" onClick={all(['light'], 'on')}>
            <Icon name="bulb" size={18} /> Alle Lichter an
          </button>
          <button type="button" onClick={all(['light'], 'off')}>
            <Icon name="bulb" size={18} /> Alle Lichter aus
          </button>
          <button type="button" onClick={all(['cover'], 'on')}>
            <Icon name="up" size={18} /> Rollläden hoch
          </button>
          <button type="button" onClick={all(['cover'], 'off')}>
            <Icon name="down" size={18} /> Rollläden runter
          </button>
          <button type="button" className="danger-soft" onClick={all(['light', 'outlet', 'media'], 'off')}>
            <Icon name="power" size={18} /> Alles aus
          </button>
        </div>

        {floors.length === 0 && <p className="hint">Noch keine Geräte. Mit dem Werkzeug „Schalter“ Licht, Rollladen oder Steckdose auf eine Wand setzen.</p>}
        {floors.map((f) => (
          <div key={f.id} className="hub-floor">
            {home.floors.length > 1 && <h3>{f.name}</h3>}
            <div className="hub-rooms">
              {f.rooms.map((r) => (
                <section key={r.id || 'none'} className="hub-room switches">
                  <h4>{r.name}</h4>
                  <ul>
                    {r.devices.map((d) => (
                      <HubRow key={d.item.id} d={d} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        ))}
        <p className="hint">Gerätenamen antippen öffnet Timer und Zeitplan.</p>
      </section>
    </div>
  )
}
