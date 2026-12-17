import { deviceState, useDeviceVersion } from '../../app/devices'
import { Icon } from '../../app/icons'
import { useHome, useStore } from '../../app/store'
import { smokeAlarms } from '../../core/rules'

/** Rauchalarm: auffälliges Banner oben in jeder Ansicht, mit Raum und Weg in die Hauszentrale */
export function AlarmBanner() {
  useDeviceVersion()
  const home = useHome()
  const setHubOpen = useStore((s) => s.setHubOpen)
  if (!home) return null
  const alarms = smokeAlarms(home, deviceState)
  if (!alarms.length) return null
  const rooms = [...new Set(alarms.map((a) => a.room))].join(', ')
  return (
    <div className="alarm-banner" role="alert">
      <Icon name="alert" size={22} />
      <span>
        <strong>Rauchalarm</strong>
        <small>{rooms}</small>
      </span>
      <button type="button" onClick={() => setHubOpen(true)}>
        Hauszentrale
      </button>
    </div>
  )
}
