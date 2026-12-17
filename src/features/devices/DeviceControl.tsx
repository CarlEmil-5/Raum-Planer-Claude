import { describeState, formatTemp, isClimate, isSensor, isWorking, SENSOR_TEXT, TEMP_RANGE } from '../../core/devices'
import type { Controllable } from '../../core/devices'
import { TempKnob } from './TempKnob'
import { control, press } from '../../app/devices'
import { playClick } from '../../app/sound'
import { Icon } from '../../app/icons'
import { useFixtureState } from './useFixtureState'

/**
 * Die kleine Steueranzeige eines Schalters: Licht an/aus und dimmen, Rollladen hoch/stopp/runter und Position,
 * Heizung und Klimaanlage mit Drehregler für die Temperatur.
 * Alle Befehle gehen über den Geräte-Anbieter, nie direkt an ein Gerät.
 */
export function DeviceControl({ fixture, compact = false }: { fixture: Controllable; compact?: boolean }) {
  const s = useFixtureState(fixture)
  if (!s) return <p className="hint">Kein Gerät verbunden.</p>

  if (isClimate(s)) {
    const r = TEMP_RANGE[s.kind]
    const set = (v: number) => control(fixture, { type: 'set_temperature', value: v })
    const nudge = (d: number) => set(Math.min(r.max, Math.max(r.min, s.target + d)))
    const presets = s.kind === 'heater' ? [18, 20, 21, 23] : [20, 22, 24, 26]
    const working = isWorking(s)
    if (compact) {
      // Kompakt (Listen, Hauszentrale): Solltemperatur und Ein/Aus; Feineinstellung über das Raumklima oder den Drehregler im Optionsfenster
      return (
        <div className={`device-ctl climate ${s.kind}${s.on ? ' on' : ''} compact`}>
          <span className="temp" aria-live="polite">
            {s.on ? formatTemp(s.target, false) : 'Aus'}
          </span>
          <button type="button" className="power" aria-pressed={s.on} onClick={() => press(fixture)} aria-label={s.on ? `${fixture.name} ausschalten` : `${fixture.name} einschalten`}>
            <Icon name="power" size={18} />
          </button>
        </div>
      )
    }
    return (
      <div className={`device-ctl climate ${s.kind}${s.on ? ' on' : ''}${working ? ' working' : ''}`}>
        <div className="knob-row">
          <button type="button" className="step" onClick={() => nudge(-r.step)} aria-label="Kälter">
            <Icon name="minus" size={20} />
          </button>
          <TempKnob value={s.target} current={s.current} min={r.min} max={r.max} step={r.step} on={s.on} mode={s.kind} label={`Solltemperatur ${fixture.name}`} onChange={set} />
          <button type="button" className="step" onClick={() => nudge(r.step)} aria-label="Wärmer">
            <Icon name="plus" size={20} />
          </button>
        </div>
        <div className="presets" role="group" aria-label="Temperatur wählen">
          {presets.map((v) => (
            <button key={v} type="button" className={s.on && s.target === v ? 'on' : ''} onClick={() => set(v)}>
              {v} °C
            </button>
          ))}
        </div>
        <button type="button" className="power" aria-pressed={s.on} onClick={() => press(fixture)} aria-label={s.on ? `${fixture.name} ausschalten` : `${fixture.name} einschalten`}>
          <Icon name="power" size={22} />
          <span>{s.on ? (working ? (s.kind === 'heater' ? 'Heizt' : 'Kühlt') : 'An') : 'Aus'}</span>
        </button>
        <span className="sr-only" aria-live="polite">
          {describeState(s)}
        </span>
      </div>
    )
  }

  if (isSensor(s)) {
    // Melder zeigen nur ihren Zustand. In der Demo lässt sich das Ereignis zum Ausprobieren auslösen.
    const demo = fixture.device?.provider === 'demo'
    const simulate: Record<typeof s.kind, [string, string]> = {
      contact: ['Fenster öffnen', 'Fenster schließen'],
      smoke: ['Rauch auslösen', 'Alarm beenden'],
      motion: ['Bewegung auslösen', 'Zurücksetzen'],
    }
    return (
      <div className={`device-ctl sensor ${s.kind}${s.active ? ' on' : ''}${compact ? ' compact' : ''}`}>
        <span className="sensor-state" aria-live="polite">
          <i aria-hidden="true" />
          {compact ? (s.active ? SENSOR_TEXT[s.kind][1].replace('!', '') : 'Ruhe') : describeState(s)}
        </span>
        {demo && !compact && (
          <button type="button" className="simulate" onClick={() => control(fixture, { type: 'toggle' })}>
            Demo: {simulate[s.kind][s.active ? 1 : 0]}
          </button>
        )}
      </div>
    )
  }

  if (s.kind === 'media' || s.kind === 'outlet') {
    return (
      <div className={`device-ctl ${s.kind}${s.on ? ' on' : ''}${compact ? ' compact' : ''}`}>
        <button type="button" className="power" aria-pressed={s.on} onClick={() => press(fixture)} aria-label={s.on ? `${fixture.name} ausschalten` : `${fixture.name} einschalten`}>
          <Icon name="power" size={compact ? 18 : 22} />
          {!compact && <span>{s.on ? (s.kind === 'media' ? 'Läuft' : 'An') : 'Aus'}</span>}
        </button>
      </div>
    )
  }

  if (s.kind === 'light') {
    const dimmable = !('dimmable' in fixture) || fixture.dimmable !== false
    return (
      <div className={`device-ctl light${s.on ? ' on' : ''}${compact ? ' compact' : ''}`}>
        <button type="button" className="power" aria-pressed={s.on} onClick={() => press(fixture)} aria-label={s.on ? `${fixture.name} ausschalten` : `${fixture.name} einschalten`}>
          <Icon name="power" size={compact ? 18 : 22} />
          {!compact && <span>{s.on ? 'An' : 'Aus'}</span>}
        </button>
        {dimmable && !compact && (
          <label className="slider">
            <span>Helligkeit {s.on ? `${s.brightness} %` : 'aus'}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={s.on ? s.brightness : 0}
              onChange={(e) => control(fixture, { type: 'set_brightness', value: Number(e.target.value) })}
              aria-label="Helligkeit"
              style={{ '--pct': `${s.on ? s.brightness : 0}%` } as React.CSSProperties}
            />
          </label>
        )}
        {dimmable && !compact && (
          <div className="presets" role="group" aria-label="Helligkeit wählen">
            {[25, 50, 75, 100].map((v) => (
              <button key={v} type="button" className={s.on && s.brightness === v ? 'on' : ''} onClick={() => control(fixture, { type: 'set_brightness', value: v })}>
                {v} %
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  const shown = Math.round(s.target ?? s.position)
  const moving = s.target !== null
  return (
    <div className={`device-ctl cover${compact ? ' compact' : ''}`}>
      <div className="cover-btns" role="group" aria-label={`${fixture.name} fahren`}>
        <button type="button" className={moving && s.target! > s.position ? 'on' : ''} onClick={() => {
            control(fixture, { type: 'open' })
            playClick('on')
          }} aria-label="Hochfahren" title="Hoch">
          <Icon name="up" size={18} />
        </button>
        <button type="button" onClick={() => control(fixture, { type: 'stop' })} aria-label="Anhalten" title="Stopp" disabled={!moving && compact}>
          <Icon name="stop" size={14} />
        </button>
        <button type="button" className={moving && s.target! < s.position ? 'on' : ''} onClick={() => {
            control(fixture, { type: 'close' })
            playClick('off')
          }} aria-label="Runterfahren" title="Runter">
          <Icon name="down" size={18} />
        </button>
      </div>
      {!compact && (
        <>
          <div className="shutter" aria-hidden="true">
            <div className="slats" style={{ height: `${100 - s.position}%` }} />
          </div>
          <label className="slider">
            <span>{moving ? `Offen ${Math.round(s.position)} % → ${shown} %` : `Offen ${shown} %`}</span>
            <input type="range" min={0} max={100} step={5} value={shown} onChange={(e) => control(fixture, { type: 'set_position', value: Number(e.target.value) })} aria-label="Position (offen in Prozent)" style={{ '--pct': `${shown}%` } as React.CSSProperties} />
          </label>
        </>
      )}
      <span className="sr-only" aria-live="polite">
        {describeState(s)}
      </span>
    </div>
  )
}
