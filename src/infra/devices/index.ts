import type { DeviceProvider, ProviderId } from '../../core/devices'
import { createDemoProvider } from './demo'

/**
 * Verfügbare Geräte-Anbieter. Die Demo ist immer da; Home Assistant meldet sich nach der Anmeldung des Nutzers an.
 * Zugangsdaten liegen nie im Code, sondern kommen aus der Anmeldung und werden verschlüsselt gespeichert.
 */
const providers = new Map<ProviderId, DeviceProvider>([['demo', createDemoProvider()]])
const registryListeners = new Set<() => void>()
let registryVersion = 0
const changed = () => {
  registryVersion++
  registryListeners.forEach((l) => l())
}

export const getProvider = (id: ProviderId): DeviceProvider | undefined => providers.get(id)
export const allProviders = (): DeviceProvider[] => [...providers.values()]

export function registerProvider(p: DeviceProvider): void {
  providers.set(p.id, p)
  changed()
}

export function removeProvider(id: ProviderId): void {
  if (id !== 'demo' && providers.delete(id)) changed()
}

/** Meldet, wenn ein Anbieter hinzukommt oder wegfällt */
export function onProvidersChange(fn: () => void): () => void {
  registryListeners.add(fn)
  return () => registryListeners.delete(fn)
}
export const providersVersion = () => registryVersion
