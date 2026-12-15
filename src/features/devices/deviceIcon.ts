import { isFixture, type Controllable } from '../../core/devices'

/** Symbolname je Gerät: Fernseher, Rollladen, Steckdose oder Licht */
export const deviceIcon = (item: Controllable) => (!isFixture(item) ? 'tv' : item.kind === 'blind' ? 'blind' : item.kind === 'socket' ? 'socket' : 'bulb')
