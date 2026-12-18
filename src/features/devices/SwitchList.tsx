import { describeState } from '../../core/devices'
import { isSwitch, roomName } from '../../core/fixtures'
import type { Floor } from '../../core/model'
import { Icon } from '../../app/icons'
import { useStore } from '../../app/store'
import { DeviceControl } from './DeviceControl'
import { useFixtureState } from './useFixtureState'
import { deviceIcon } from './deviceIcon'
import type { Furniture } from '../../core/model'
import { deviceShapeKind, isActive, type Controllable } from '../../core/devices'

function Row({ floor, f }: { floor: Floor; f: Controllable }) {
  const select = useStore((s) => s.select)
  const s = useFixtureState(f)
  const lit = s?.kind !== 'cover' && isActive(s)
  const isFixture = 'kind' in f
  return (
    <li className={`${'kind' in f ? f.kind : 'tv'}${lit ? ' lit' : ''}`}>
      <button type="button" className="sw-name" onClick={() => select({ kind: isFixture ? 'fixture' : 'furniture', id: f.id })}>
        <Icon name={deviceIcon(f)} size={18} />
        <span>
          <strong>{f.name}</strong>
          <small>{[isFixture ? roomName(floor, f.roomId) : 'Gerät', describeState(s)].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
      <DeviceControl fixture={f} compact />
    </li>
  )
}

/** Alle Schalter der Etage auf einen Blick, mit schnellem Schalten */
export function SwitchList({ floor }: { floor: Floor }) {
  const items: Controllable[] = [...floor.fixtures.filter((f) => isSwitch(f) && f.device), ...floor.furniture.filter((x: Furniture) => deviceShapeKind(x.shape) && x.device)]
  const setTool = useStore((s) => s.setTool)
  return (
    <div className="switches">
      <h3>Licht, Rollläden, Steckdosen, Heizung und Geräte</h3>
      {items.length ? (
        <ul>
          {items.map((f) => (
            <Row key={f.id} floor={floor} f={f} />
          ))}
        </ul>
      ) : (
        <p className="hint">Noch keine Schalter. Mit dem Werkzeug „Schalter“ (S) auf eine Wand tippen.</p>
      )}
      {items.length > 0 && (
        <button type="button" className="small" onClick={() => setTool('switch')}>
          <Icon name="plus" size={16} /> Schalter setzen
        </button>
      )}
    </div>
  )
}
