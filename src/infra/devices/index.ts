import type { DeviceProvider, ProviderId } from '../../core/devices'
import { createDemoProvider } from './demo'

/**
 * Verfügbare Geräte-Anbieter. Weitere Adapter (Home Assistant, HomeKit, Matter) melden sich hier an,
 * Zugangsdaten liegen nie im Code, sondern kommen später aus der Anmeldung des Nutzers.
 */
const providers = new Map<ProviderId, DeviceProvider>([['demo', createDemoProvider()]])

export const getProvider = (id: ProviderId): DeviceProvider | undefined => providers.get(id)
export const allProviders = (): DeviceProvider[] => [...providers.values()]
