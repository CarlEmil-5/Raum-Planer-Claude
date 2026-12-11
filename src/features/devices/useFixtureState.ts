import type { Controllable, DeviceState } from '../../core/devices'
import { deviceState, useDeviceVersion } from '../../app/devices'

/** Zustand eines Schalters, wird bei jeder Geräteänderung neu gelesen */
export function useFixtureState(f: Controllable): DeviceState | undefined {
  useDeviceVersion()
  return deviceState(f)
}
