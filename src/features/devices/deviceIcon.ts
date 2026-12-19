import { isFixture, type Controllable } from '../../core/devices'

const FIXTURE_ICON: Record<string, string> = { blind: 'blind', socket: 'socket', heater: 'heater', ac: 'ac', panel: 'panel', contact: 'contact', smoke: 'smoke', motion: 'motion' }

/** Symbolname je Gerät: Fernseher (auch Bildschirm, Leinwand), Poolabdeckung wie Rollladen, Steckdose, Heizung, Klimaanlage oder Licht */
export const deviceIcon = (item: Controllable) => (!isFixture(item) ? (item.shape === 'pool' ? 'blind' : 'tv') : (FIXTURE_ICON[item.kind] ?? 'bulb'))
