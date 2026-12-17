import { useState } from 'react'
import { connectHa, disconnectHa, useHa } from '../../app/homeAssistant'
import { Icon } from '../../app/icons'
import { useSession } from '../../app/session'
import { useStore } from '../../app/store'
import { updateFixture } from '../../core/commands'
import { deviceKindOf, type DeviceKind } from '../../core/devices'
import type { DeviceLink, Fixture } from '../../core/model'
import { demoDevice, isSwitch } from '../../core/fixtures'
import { DOMAINS } from '../../infra/devices/haMapping'

/** Hauszentrale: Home Assistant verbinden oder trennen */
export function HaConnect() {
  const { status, url, error, provider } = useHa()
  const signedIn = useSession((s) => !!s.session)
  const [input, setInput] = useState(url ?? '')
  return (
    <section className={`hub-block ha${status === 'connected' ? ' on' : ''}`}>
      <h3>
        <Icon name="house" size={18} /> Echte Geräte (Home Assistant)
      </h3>
      {status === 'connected' ? (
        <>
          <p>
            Verbunden mit <strong>{url}</strong> · {provider?.entities().length ?? 0} Entitäten. Ein Gerät verknüpfst du im Plan: Schalter antippen, dann unter „Gerät“ die Entität wählen.
          </p>
          <button type="button" onClick={disconnectHa}>
            Trennen
          </button>
        </>
      ) : !signedIn ? (
        <p className="hint">Dafür brauchst du ein Konto: Die Zugangsdaten für Home Assistant werden nur verschlüsselt mit deinem Konto gespeichert, im Gastmodus geht das nicht.</p>
      ) : (
        <>
          <p className="hint">Die Anmeldung läuft direkt bei Home Assistant, die App sieht dein Passwort nie. Home Assistant muss über https erreichbar sein und diese App unter http → cors_allowed_origins erlauben.</p>
          <div className="row">
            <label className="field">
              <span>Adresse</span>
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://mein-zuhause.ui.nabu.casa" inputMode="url" autoCapitalize="off" autoCorrect="off" />
            </label>
            <button type="button" className="primary" disabled={status === 'connecting' || !input.trim()} onClick={() => void connectHa(input)}>
              {status === 'connecting' ? 'Verbinde …' : 'Verbinden'}
            </button>
          </div>
        </>
      )}
      {error && <p className="voice-reply">{error}</p>}
    </section>
  )
}

/** Im Schalter-Panel: Gerät wählen (Demo oder eine passende Home-Assistant-Entität) */
export function DeviceLinkPicker({ floorId, fixture }: { floorId: string; fixture: Fixture }) {
  const dispatch = useStore((s) => s.dispatch)
  const provider = useHa((s) => s.provider)
  if (!provider || !isSwitch(fixture) || fixture.kind === 'panel') return null
  const kind: DeviceKind = deviceKindOf(fixture)
  const domains = DOMAINS[kind]
  const options = provider.entities().filter((e) => domains.includes(e.domain))
  const value = fixture.device?.provider === 'home_assistant' ? fixture.device.ref : ''
  const set = (device: DeviceLink | undefined) => dispatch(updateFixture(floorId, fixture.id, { device }))
  return (
    <label className="field">
      <span>Gerät in Home Assistant</span>
      <select value={value} onChange={(e) => set(e.target.value ? { provider: 'home_assistant', ref: e.target.value } : demoDevice(fixture.kind, fixture.id))}>
        <option value="">Demo (nicht verknüpft)</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name} ({o.id})
          </option>
        ))}
      </select>
    </label>
  )
}
