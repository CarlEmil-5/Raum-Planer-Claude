import { updateFurniture } from '../../core/commands'
import { demoTv, describeState } from '../../core/devices'
import type { Floor, Furniture } from '../../core/model'
import { providerLabel } from '../../app/devices'
import { Icon } from '../../app/icons'
import { useStore } from '../../app/store'
import { DeviceControl } from './DeviceControl'
import { useFixtureState } from './useFixtureState'

/** Fernseher ausgewählt: kleine Anzeige zum Ein- und Ausschalten, oder Verbinden, falls noch kein Gerät hinterlegt ist */
export function TvPanel({ floor, item }: { floor: Floor; item: Furniture }) {
  const dispatch = useStore((s) => s.dispatch)
  const s = useFixtureState(item)
  const on = s?.kind === 'media' && s.on
  return (
    <div className={`device-card media${on ? ' lit tv-on' : ''}`}>
      <header>
        <span className="badge">
          <Icon name="tv" size={22} />
        </span>
        <span>
          <h2>{item.name}</h2>
          <small>{item.device ? `${providerLabel(item)} · ${describeState(s)}` : 'Noch nicht verbunden'}</small>
        </span>
      </header>
      {item.device ? (
        <DeviceControl fixture={item} />
      ) : (
        <button type="button" className="primary" onClick={() => dispatch(updateFurniture(floor.id, item.id, { device: demoTv(item.id) }))}>
          Als Smart-TV steuern (Demo)
        </button>
      )}
      <p className="hint">Echte Fernseher folgen über Home Assistant, das viele Smart-TVs einbindet. Die App bekommt dabei nur Zugriff auf die freigegebenen Geräte.</p>
    </div>
  )
}
