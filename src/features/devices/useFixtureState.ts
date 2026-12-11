import type { DeviceState } from '../../core/devices'
import type { Fixture } from '../../core/model'
import { deviceState, useDeviceVersion } from '../../app/devices'

/** Zustand eines Schalters, wird bei jeder Geräteänderung neu gelesen */
export function useFixtureState(f: Fixture): DeviceState | undefined {
  useDeviceVersion()
  return deviceState(f)
}
