import { updateFurniture } from '../../core/commands'
import { demoDeviceFor, describeState, deviceShapeKind } from '../../core/devices'
import type { Floor, Furniture } from '../../core/model'
import { providerLabel } from '../../app/devices'
import { Icon } from '../../app/icons'
import { useStore } from '../../app/store'
import { DeviceControl } from './DeviceControl'
import { useFixtureState } from './useFixtureState'

/**
 * Möbel mit Gerät ausgewählt (Fernseher, Kinoleinwand, Pool mit Abdeckung): kleine Anzeige zum Schalten,
 * oder Verbinden, falls noch kein Gerät hinterlegt ist
 */
export function TvPanel({ floor, item }: { floor: Floor; item: Furniture }) {
  const dispatch = useStore((s) => s.dispatch)
  const s = useFixtureState(item)
  const cover = deviceShapeKind(item.shape) === 'cover'
  const on = s?.kind === 'media' && s.on
  const device = demoDeviceFor(item.shape, item.id)
  return (
    <div className={`device-card ${cover ? 'cover' : 'media'}${on ? ' lit tv-on' : ''}`}>
      <header>
        <span className="badge">
          <Icon name={cover ? 'blind' : 'tv'} size={22} />
        </span>
        <span>
          <h2>{item.name}</h2>
          <small>{item.device ? `${providerLabel(item)} · ${describeState(s)}` : 'Noch nicht verbunden'}</small>
        </span>
      </header>
      {item.device ? (
        <DeviceControl fixture={item} />
      ) : (
        device && (
          <button type="button" className="primary" onClick={() => dispatch(updateFurniture(floor.id, item.id, { device }))}>
            {cover ? 'Poolabdeckung steuern (Demo)' : 'Als Smart-TV steuern (Demo)'}
          </button>
        )
      )}
      <p className="hint">
        {cover
          ? 'Tippen auf den Pool öffnet oder schließt die Rollabdeckung. Echte Antriebe folgen über Home Assistant (wie ein Rollladen).'
          : 'Echte Fernseher folgen über Home Assistant, das viele Smart-TVs einbindet. Die App bekommt dabei nur Zugriff auf die freigegebenen Geräte.'}
      </p>
    </div>
  )
}
