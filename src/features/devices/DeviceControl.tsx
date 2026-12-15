import { describeState } from '../../core/devices'
import type { Controllable } from '../../core/devices'
import { control, press } from '../../app/devices'
import { playClick } from '../../app/sound'
import { Icon } from '../../app/icons'
import { useFixtureState } from './useFixtureState'

/**
 * Die kleine Steueranzeige eines Schalters: Licht an/aus und dimmen, Rollladen hoch/stopp/runter und Position.
 * Alle Befehle gehen über den Geräte-Anbieter, nie direkt an ein Gerät.
 */
export function DeviceControl({ fixture, compact = false }: { fixture: Controllable; compact?: boolean }) {
  const s = useFixtureState(fixture)
  if (!s) return <p className="hint">Kein Gerät verbunden.</p>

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
