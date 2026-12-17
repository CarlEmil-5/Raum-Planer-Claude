import { useEffect } from 'react'
import { cancelTimer, startTimer, useTimer } from '../../app/automation'
import { Icon } from '../../app/icons'
import { useHome, useStore } from '../../app/store'
import { updateFixture, updateFurniture } from '../../core/commands'
import { actionLabel, describeState, deviceKindOf, isActive, isFixture, timerTarget, type Controllable, isSensorKind } from '../../core/devices'
import { roomOfDevice } from '../../core/hub'
import type { Floor, ScheduleEntry } from '../../core/model'
import { describeDays, formatCountdown, newScheduleEntry, WEEKDAYS } from '../../core/schedule'
import { DeviceControl } from './DeviceControl'
import { deviceIcon } from './deviceIcon'
import { useFixtureState } from './useFixtureState'

const TIMER_MINUTES = [1, 5, 15, 30, 60, 120]
const minutesLabel = (m: number) => (m < 60 ? `${m} min` : `${m / 60} h`)

/**
 * Optionen eines Geräts, geöffnet per Doppeltippen oder langem Drücken (Plan, 3D, Hauszentrale):
 * Name, Schalten, Timer und Zeitplan. Änderungen am Haus laufen als Befehl, Schalten über den Geräte-Anbieter.
 */
export function DeviceSheet() {
  const sheet = useStore((s) => s.deviceSheet)
  const close = useStore((s) => s.closeDeviceSheet)
  const home = useHome()
  const floor = home?.floors.find((f) => f.id === sheet?.floorId)
  const item: Controllable | undefined = floor && sheet ? (floor.fixtures.find((x) => x.id === sheet.id) ?? floor.furniture.find((x) => x.id === sheet.id)) : undefined

  useEffect(() => {
    if (!sheet) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet, close])

  if (!sheet || !floor || !item || !item.device) return null
  return (
    <div className="ds-backdrop" onClick={close}>
      <section className="ds device-sheet" role="dialog" aria-modal="true" aria-label={`Optionen ${item.name}`} onClick={(e) => e.stopPropagation()}>
        <SheetBody floor={floor} item={item} onClose={close} />
      </section>
    </div>
  )
}

function SheetBody({ floor, item, onClose }: { floor: Floor; item: Controllable; onClose: () => void }) {
  const dispatch = useStore((s) => s.dispatch)
  const select = useStore((s) => s.select)
  const s = useFixtureState(item)
  const timer = useTimer(item)
  const kind = deviceKindOf(item)
  const room = floor.rooms.find((r) => r.id === roomOfDevice(floor, item))
  const fixture = isFixture(item)
  const update = (patch: { name?: string; schedule?: ScheduleEntry[] }) => dispatch(fixture ? updateFixture(floor.id, item.id, patch) : updateFurniture(floor.id, item.id, patch))
  const schedule = item.schedule ?? []
  const setEntry = (id: string, patch: Partial<ScheduleEntry>) => update({ schedule: schedule.map((e) => (e.id === id ? { ...e, ...patch } : e)) })
  const to = s ? timerTarget(s) : 'off'
  const active = s?.kind !== 'cover' && isActive(s)
  const sensor = isSensorKind(kind)

  return (
    <>
      <header className="ds-head">
        <span className={`badge${active ? ' lit' : ''}`}>
          <Icon name={deviceIcon(item)} size={22} />
        </span>
        <label className="ds-name">
          <span className="sr-only">Name</span>
          <input key={item.id + item.name} defaultValue={item.name} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== item.name && update({ name: e.target.value.trim() })} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
          <small>{[room?.name ?? 'Kein Raum', describeState(s)].join(' · ')}</small>
        </label>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Schließen">
          <Icon name="close" />
        </button>
      </header>

      <div className="device-card">
        <DeviceControl fixture={item} />
      </div>

      {sensor ? (
        <p className="hint">Melder melden nur ihren Zustand, schalten lässt sich hier nichts. In der Demo löst die Schaltfläche oben das Ereignis zum Ausprobieren aus.</p>
      ) : (
        <>
        <h3>
          <Icon name="clock" size={16} /> Timer
        </h3>
        {timer ? (
          <div className="timer-run">
            <span>
              {actionLabel(kind, timer.to)} in <strong>{formatCountdown(timer.left)}</strong>
            </span>
            <button type="button" className="small" onClick={() => cancelTimer(item)}>
              Abbrechen
            </button>
          </div>
        ) : (
          <>
            <p className="hint">{actionLabel(kind, to)} nach</p>
            <div className="chips timer-chips" role="group" aria-label={`${actionLabel(kind, to)} nach`}>
              {TIMER_MINUTES.map((m) => (
                <button key={m} type="button" className="chip" onClick={() => startTimer(item, m, to)}>
                  {minutesLabel(m)}
                </button>
              ))}
            </div>
          </>
        )}

        <h3>Zeitplan</h3>
        {schedule.length === 0 && <p className="hint">Noch keine festen Zeiten.</p>}
        <ul className="schedule">
          {schedule.map((e) => (
            <li key={e.id} className={e.enabled === false ? 'off' : ''}>
              <div className="row">
                <input type="time" value={e.time} aria-label="Uhrzeit" onChange={(ev) => /^\d\d:\d\d$/.test(ev.target.value) && setEntry(e.id, { time: ev.target.value })} />
                <select value={e.action} aria-label="Aktion" onChange={(ev) => setEntry(e.id, { action: ev.target.value as 'on' | 'off' })}>
                  <option value="on">{actionLabel(kind, 'on')}</option>
                  <option value="off">{actionLabel(kind, 'off')}</option>
                </select>
                <label className="check" title="Aktiv">
                  <input type="checkbox" checked={e.enabled !== false} onChange={(ev) => setEntry(e.id, { enabled: ev.target.checked })} />
                  <span className="sr-only">Aktiv</span>
                </label>
                <button type="button" className="icon-btn" aria-label="Zeit löschen" onClick={() => update({ schedule: schedule.filter((x) => x.id !== e.id) })}>
                  <Icon name="trash" size={18} />
                </button>
              </div>
              <div className="days" role="group" aria-label={`Tage: ${describeDays(e.days)}`}>
                {WEEKDAYS.map((w) => {
                  const on = e.days.includes(w.day)
                  return (
                    <button key={w.day} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => setEntry(e.id, { days: on ? e.days.filter((d) => d !== w.day) : [...e.days, w.day] })}>
                      {w.short}
                    </button>
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
        <div className="row">
          <button type="button" className="small" onClick={() => update({ schedule: [...schedule, newScheduleEntry('on')] })}>
            <Icon name="plus" size={16} /> {actionLabel(kind, 'on')}
          </button>
          <button type="button" className="small" onClick={() => update({ schedule: [...schedule, newScheduleEntry('off')] })}>
            <Icon name="plus" size={16} /> {actionLabel(kind, 'off')}
          </button>
        </div>
        <p className="hint">Timer und Zeitplan laufen in der Demo, solange die App offen ist. Mit echten Geräten übernimmt das später die Zentrale.</p>
        </>
      )}

      <button
        type="button"
        className="small"
        onClick={() => {
          select({ kind: fixture ? 'fixture' : 'furniture', id: item.id })
          onClose()
        }}
      >
        Im Plan bearbeiten (Raum, Höhe, Entfernen)
      </button>
    </>
  )
}
