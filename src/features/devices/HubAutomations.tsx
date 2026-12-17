import { useState } from 'react'
import { deviceState, endVacation, startVacation, useDeviceVersion } from '../../app/devices'
import { Icon } from '../../app/icons'
import { useStore } from '../../app/store'
import { addAutomation, deleteAutomation, updateAutomation } from '../../core/commands'
import { allDevices, describeAutomation, KIND_PLURAL, sunTimes } from '../../core/automations'
import { deviceKindOf, isSensorKind, SENSOR_TEXT, type SensorState } from '../../core/devices'
import type { AutomationAction, AutomationTrigger, Home } from '../../core/model'
import { ALL_DAYS, describeDays, WEEKDAYS } from '../../core/schedule'
import { SCENES } from '../../core/scenes'
import { PREHEAT_H, PREHEAT_TEMP } from '../../core/vacation'

const hhmm = (d: Date) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

/** Aktion aus dem Auswahlfeld: scene:night, all:cover:off, dev:<id>:on */
function decodeAction(v: string): AutomationAction {
  const [type, a, b] = v.split(':')
  if (type === 'scene') return { type: 'scene', scene: a as 'morning' }
  if (type === 'all') return { type: 'all', kind: a as 'light', to: b as 'on' | 'off' }
  return { type: 'device', deviceId: a, to: b as 'on' | 'off' }
}

/** Formular für eine neue Automation: Wenn (Uhrzeit, Sonne, Melder) → Dann (Szene, alle einer Art, einzelnes Gerät) */
function NewAutomation({ home, onDone }: { home: Home; onDone: () => void }) {
  const dispatch = useStore((s) => s.dispatch)
  const devices = allDevices(home)
  const sensors = devices.filter((d) => isSensorKind(deviceKindOf(d)))
  const switchable = devices.filter((d) => !isSensorKind(deviceKindOf(d)))
  const [kind, setKind] = useState<'time' | 'sunrise' | 'sunset' | 'sensor'>('sunset')
  const [time, setTime] = useState('07:00')
  const [offset, setOffset] = useState(0)
  const [days, setDays] = useState<number[]>([...ALL_DAYS])
  const [sensor, setSensor] = useState(sensors[0]?.id ?? '')
  const [to, setTo] = useState<'active' | 'inactive'>('active')
  const [action, setAction] = useState('all:cover:off')
  const sensorKind = deviceKindOf(sensors.find((s) => s.id === sensor) ?? sensors[0] ?? devices[0]) as SensorState['kind']
  const [sun] = useState(() => sunTimes(new Date()))

  const save = () => {
    const trigger: AutomationTrigger =
      kind === 'time' ? { type: 'time', time, days } : kind === 'sensor' ? { type: 'sensor', deviceId: sensor, to } : { type: 'sun', event: kind, offset, days }
    dispatch(addAutomation({ trigger, action: decodeAction(action), enabled: true }))
    onDone()
  }

  return (
    <div className="auto-form">
      <label className="field">
        <span>Wenn</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="time">Uhrzeit</option>
          <option value="sunrise">Sonnenaufgang{sun ? ` (heute ${hhmm(sun.sunrise)})` : ''}</option>
          <option value="sunset">Sonnenuntergang{sun ? ` (heute ${hhmm(sun.sunset)})` : ''}</option>
          {sensors.length > 0 && <option value="sensor">Melder meldet etwas</option>}
        </select>
      </label>
      {kind === 'time' && (
        <label className="field">
          <span>Uhrzeit</span>
          <input type="time" value={time} onChange={(e) => /^\d\d:\d\d$/.test(e.target.value) && setTime(e.target.value)} />
        </label>
      )}
      {(kind === 'sunrise' || kind === 'sunset') && (
        <label className="field">
          <span>Versatz</span>
          <select value={offset} onChange={(e) => setOffset(Number(e.target.value))}>
            {[-60, -30, -15, 0, 15, 30, 60].map((m) => (
              <option key={m} value={m}>
                {m === 0 ? 'genau dann' : `${Math.abs(m)} min ${m < 0 ? 'vorher' : 'danach'}`}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind !== 'sensor' && (
        <div className="days" role="group" aria-label={`Tage: ${describeDays(days)}`}>
          {WEEKDAYS.map((w) => {
            const on = days.includes(w.day)
            return (
              <button key={w.day} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => setDays(on ? days.filter((d) => d !== w.day) : [...days, w.day])}>
                {w.short}
              </button>
            )
          })}
        </div>
      )}
      {kind === 'sensor' && (
        <>
          <label className="field">
            <span>Melder</span>
            <select value={sensor} onChange={(e) => setSensor(e.target.value)}>
              {sensors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Meldet</span>
            <select value={to} onChange={(e) => setTo(e.target.value as typeof to)}>
              <option value="active">{SENSOR_TEXT[sensorKind]?.[1] ?? 'aktiv'}</option>
              <option value="inactive">{SENSOR_TEXT[sensorKind]?.[0] ?? 'ruhig'}</option>
            </select>
          </label>
        </>
      )}
      <label className="field">
        <span>Dann</span>
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          <optgroup label="Szene">
            {SCENES.map((s) => (
              <option key={s.id} value={`scene:${s.id}`}>
                {s.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Alle auf einmal">
            {(Object.keys(KIND_PLURAL) as (keyof typeof KIND_PLURAL)[]).flatMap((k) =>
              (['on', 'off'] as const).map((t) => (
                <option key={`${k}${t}`} value={`all:${k}:${t}`}>
                  Alle {KIND_PLURAL[k]} {k === 'cover' ? (t === 'on' ? 'hoch' : 'runter') : t === 'on' ? 'an' : 'aus'}
                </option>
              )),
            )}
          </optgroup>
          <optgroup label="Einzelnes Gerät">
            {switchable.flatMap((d) =>
              (['on', 'off'] as const).map((t) => (
                <option key={`${d.id}${t}`} value={`dev:${d.id}:${t}`}>
                  {d.name} {deviceKindOf(d) === 'cover' ? (t === 'on' ? 'hoch' : 'runter') : t === 'on' ? 'an' : 'aus'}
                </option>
              )),
            )}
          </optgroup>
        </select>
      </label>
      <div className="row">
        <button type="button" className="primary" onClick={save} disabled={(kind === 'sensor' && !sensor) || (kind !== 'sensor' && days.length === 0)}>
          Speichern
        </button>
        <button type="button" onClick={onDone}>
          Abbrechen
        </button>
      </div>
    </div>
  )
}

/** Liste der Automationen mit An/Aus und Löschen, darunter das Formular für neue */
export function HubAutomations({ home }: { home: Home }) {
  const dispatch = useStore((s) => s.dispatch)
  const [adding, setAdding] = useState(false)
  const list = home.automations ?? []
  return (
    <section className="hub-block">
      <h3>
        <Icon name="scene" size={18} /> Automationen
      </h3>
      {list.length === 0 && !adding && <p className="hint">Noch keine Regeln. Zum Beispiel: bei Sonnenuntergang alle Rollläden runter.</p>}
      <ul className="auto-list">
        {list.map((a) => {
          const d = describeAutomation(home, a)
          return (
            <li key={a.id} className={a.enabled ? '' : 'off'}>
              <span>
                <small>Wenn {d.when}</small>
                <strong>{d.then}</strong>
              </span>
              <label className="check" title={a.enabled ? 'Aktiv' : 'Pausiert'}>
                <input type="checkbox" checked={a.enabled} onChange={(e) => dispatch(updateAutomation(a.id, { enabled: e.target.checked }))} />
                <span className="sr-only">Aktiv</span>
              </label>
              <button type="button" className="icon-btn" aria-label="Automation löschen" onClick={() => dispatch(deleteAutomation(a.id))}>
                <Icon name="trash" size={18} />
              </button>
            </li>
          )
        })}
      </ul>
      {adding ? (
        <NewAutomation home={home} onDone={() => setAdding(false)} />
      ) : (
        <button type="button" className="small" onClick={() => setAdding(true)}>
          <Icon name="plus" size={16} /> Neue Automation
        </button>
      )}
    </section>
  )
}

/** Datum für input type=datetime-local in Ortszeit */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

/** Urlaubsmodus: an/aus und Rückkehr; während er läuft, die Simulation erklären */
export function VacationCard({ home }: { home: Home }) {
  useDeviceVersion()
  const dispatch = useStore((s) => s.dispatch)
  const v = home.vacation
  const active = !!v?.active
  const [ret, setRet] = useState(() => {
    // Vorschlag: in einer Woche um 18 Uhr
    const d = v?.returnAt ? new Date(v.returnAt) : new Date(Date.now() + 7 * 86_400_000)
    if (!v?.returnAt) d.setHours(18, 0, 0, 0)
    return localInput(d)
  })
  const back = v?.returnAt ? new Date(v.returnAt) : undefined
  return (
    <section className={`hub-block vacation${active ? ' on' : ''}`}>
      <h3>
        <Icon name="door" size={18} /> Urlaubsmodus
      </h3>
      {active ? (
        <>
          <p>
            Läuft{back ? ` bis ${back.toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}. Abends gehen einzelne Lichter zu wechselnden Zeiten an, damit das Haus bewohnt wirkt.
            {back ? ` ${PREHEAT_H} Stunden vor der Rückkehr wird auf ${PREHEAT_TEMP} °C vorgeheizt.` : ''}
          </p>
          <button type="button" className="primary" onClick={() => endVacation(home, dispatch, deviceState)}>
            Ich bin zurück
          </button>
        </>
      ) : (
        <>
          <p className="hint">Schaltet alles aus, fährt die Rollläden runter und senkt die Heizung auf 17 °C. Abends simuliert er Anwesenheit.</p>
          <div className="row">
            <label className="field">
              <span>Zurück am</span>
              <input type="datetime-local" value={ret} onChange={(e) => setRet(e.target.value)} />
            </label>
            <button type="button" className="primary" onClick={() => startVacation(home, dispatch, ret ? new Date(ret).toISOString() : undefined)}>
              Urlaub starten
            </button>
          </div>
        </>
      )}
    </section>
  )
}
