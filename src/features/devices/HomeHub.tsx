import { useEffect } from 'react'
import { pausedByOpenWindow } from '../../app/automation'
import { deviceState, runScene, setTemperatureAll, switchAll, switchClimateAll, useDeviceVersion } from '../../app/devices'
import { Icon } from '../../app/icons'
import { useHome, useStore } from '../../app/store'
import { describeState, formatTemp, isActive, isClimateKind, reduceDevice, summarizeClimate, TEMP_RANGE } from '../../core/devices'
import { hubFloors, type HubDevice, type HubRoom } from '../../core/hub'
import type { Home } from '../../core/model'
import { sceneActive, sceneSteps, SCENES } from '../../core/scenes'
import { DeviceControl } from './DeviceControl'
import { HubAutomations, VacationCard } from './HubAutomations'
import { EnergyBar, VoiceControl } from './HubExtras'
import { HaConnect } from './HaPanel'
import { deviceIcon } from './deviceIcon'
import { useFixtureState } from './useFixtureState'

function HubRow({ d }: { d: HubDevice }) {
  const open = useStore((s) => s.openDeviceSheet)
  const s = useFixtureState(d.item)
  const lit = d.kind !== 'cover' && isActive(s)
  return (
    <li className={`${d.kind}${lit ? ' lit' : ''}`}>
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
 * Raumklima: Temperatur für den ganzen Raum. Plus und Minus setzen die Solltemperatur aller Heizkörper
 * und Klimaanlagen im Raum gemeinsam, der Schalter schaltet sie zusammen ein oder aus.
 */
function RoomClimate({ room }: { room: HubRoom }) {
  useDeviceVersion()
  const items = room.devices.filter((d) => isClimateKind(d.kind)).map((d) => d.item)
  const sum = summarizeClimate(items.map(deviceState))
  if (!sum) return null
  const kinds = new Set(room.devices.filter((d) => isClimateKind(d.kind)).map((d) => d.kind))
  // Schrittweite und Grenzen: bei Heizung und Klimaanlage im selben Raum der gemeinsame Bereich
  const ranges = [...kinds].map((k) => TEMP_RANGE[k as 'heater' | 'ac'])
  const min = Math.max(...ranges.map((r) => r.min))
  const max = Math.min(...ranges.map((r) => r.max))
  const nudge = (d: number) => setTemperatureAll(items, Math.min(max, Math.max(min, sum.target + d)))
  const windowOpen = items.some(pausedByOpenWindow)
  const status = windowOpen ? 'Fenster offen' : sum.heating ? 'heizt' : sum.cooling ? 'kühlt' : sum.on ? 'hält' : 'aus'
  return (
    <div className={`room-climate${sum.on ? ' on' : ''}${sum.heating ? ' heating' : ''}${sum.cooling ? ' cooling' : ''}`} role="group" aria-label={`Raumklima ${room.name}`}>
      <span className="rc-now">
        <Icon name="thermo" size={18} />
        <span>
          <strong>{formatTemp(sum.current, false)}</strong>
          <small>{status}</small>
        </span>
      </span>
      <button type="button" className="step" onClick={() => nudge(-0.5)} aria-label={`${room.name} kälter`}>
        <Icon name="minus" size={16} />
      </button>
      <span className="temp" aria-live="polite" title="Solltemperatur für den ganzen Raum">
        {sum.on ? formatTemp(sum.target, false) : 'Aus'}
      </span>
      <button type="button" className="step" onClick={() => nudge(0.5)} aria-label={`${room.name} wärmer`}>
        <Icon name="plus" size={16} />
      </button>
      <button type="button" className="power" aria-pressed={sum.on} onClick={() => switchClimateAll(items, sum.on ? 'off' : 'on')} aria-label={sum.on ? `Klima ${room.name} ausschalten` : `Klima ${room.name} einschalten`}>
        <Icon name="power" size={18} />
      </button>
    </div>
  )
}

/** Szenen: ein Tippen stellt mehrere Geräte im ganzen Haus. Die gerade umgesetzte Szene ist hervorgehoben. */
function Scenes({ home }: { home: Home }) {
  useDeviceVersion()
  const list = SCENES.filter((sc) => sceneSteps(home, sc.id).length > 0)
  if (!list.length) return null
  return (
    <div className="hub-scenes" role="group" aria-label="Szenen">
      {list.map((sc) => {
        const active = sceneActive(home, sc.id, deviceState, reduceDevice)
        return (
          <button key={sc.id} type="button" className={active ? 'on' : ''} aria-pressed={active} onClick={() => runScene(home, sc.id)} title={sc.hint}>
            <Icon name={sc.icon} size={22} />
            <span>{sc.label}</span>
          </button>
        )
      })}
    </div>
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
    <div className="ds-backdrop" onClick={() => setOpen(false)}>
      <section className="ds hub" role="dialog" aria-modal="true" aria-label="Hauszentrale" onClick={(e) => e.stopPropagation()}>
        <header className="ds-head">
          <span className="badge lit">
            <Icon name="hub" size={22} />
          </span>
          <span className="ds-title">
            <h2>Hauszentrale</h2>
            <small>{home.name} · alle Geräte</small>
          </span>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Schließen">
            <Icon name="close" />
          </button>
        </header>

        <VoiceControl home={home} />
        <Scenes home={home} />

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
          <button type="button" onClick={all(['heater'], 'on')}>
            <Icon name="heater" size={18} /> Heizungen an
          </button>
          <button type="button" onClick={all(['heater'], 'off')}>
            <Icon name="heater" size={18} /> Heizungen aus
          </button>
          <button type="button" onClick={all(['ac'], 'off')}>
            <Icon name="ac" size={18} /> Klimaanlagen aus
          </button>
          <button type="button" className="danger-soft" onClick={all(['light', 'outlet', 'media', 'heater', 'ac'], 'off')}>
            <Icon name="power" size={18} /> Alles aus
          </button>
        </div>

        <div className="hub-blocks">
          <HubAutomations home={home} />
          <VacationCard home={home} />
          <EnergyBar home={home} />
          <HaConnect />
        </div>

        {floors.length === 0 && <p className="hint">Noch keine Geräte. Mit dem Werkzeug „Schalter“ Licht, Rollladen, Steckdose, Heizung, Klimaanlage oder einen Melder auf eine Wand setzen.</p>}
        {floors.map((f) => (
          <div key={f.id} className="hub-floor">
            {home.floors.length > 1 && <h3>{f.name}</h3>}
            <div className="hub-rooms">
              {f.rooms.map((r) => (
                <section key={r.id || 'none'} className="hub-room switches">
                  <h4>{r.name}</h4>
                  <RoomClimate room={r} />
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
        <p className="hint">Gerätenamen antippen öffnet Timer und Zeitplan, bei Heizung und Klimaanlage auch den Drehregler. Die Raumtemperatur oben in jedem Raum stellt alle Heizkörper und Klimaanlagen des Raums gemeinsam. Ist ein Fenster offen (Fensterkontakt), gehen Heizung und Klimaanlage im Raum aus und nach dem Schließen wieder an.</p>
      </section>
    </div>
  )
}
