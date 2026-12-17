import { callService, createConnection, subscribeEntities, type Auth, type Connection, type HassEntities } from 'home-assistant-js-websocket'
import type { DeviceAction, DeviceKind, DeviceProvider, DeviceState } from '../../core/devices'
import { fromEntity, toService, type HaEntity } from './haMapping'

/**
 * Anbieter für echte Geräte über Home Assistant (ADR 0003). Verbindet sich per WebSocket mit der
 * Anmeldung des Nutzers und spiegelt die Zustände aller Entitäten. Zugriff nur auf das, was Home Assistant
 * diesem Nutzer erlaubt; die Zugangsdaten liegen nie im Code.
 */
export interface HaProvider extends DeviceProvider {
  /** Alle Entitäten für die Auswahl beim Verknüpfen */
  entities(): { id: string; name: string; domain: string }[]
  close(): void
}

export async function connectHomeAssistant(auth: Auth): Promise<HaProvider> {
  const conn: Connection = await createConnection({ auth })
  let entities: HassEntities = {}
  let version = 0
  const listeners = new Set<() => void>()
  // Gleicher Zustand → dasselbe Objekt (für React): je Entität und Art zwischenspeichern
  const cache = new Map<string, { src: HaEntity | undefined; state: DeviceState }>()
  const unsub = subscribeEntities(conn, (ents) => {
    entities = ents
    version++
    listeners.forEach((l) => l())
  })
  const get = (ref: string, kind: DeviceKind): DeviceState => {
    const key = `${kind}:${ref}`
    const src = entities[ref] as HaEntity | undefined
    const hit = cache.get(key)
    if (hit && hit.src === src) return hit.state
    const state = fromEntity(kind, src)
    cache.set(key, { src, state })
    return state
  }
  return {
    id: 'home_assistant',
    label: 'Home Assistant',
    get version() {
      return version
    },
    get,
    async send(ref: string, kind: DeviceKind, action: DeviceAction) {
      const call = toService(kind, ref, action, get(ref, kind))
      if (call) await callService(conn, call.domain, call.service, call.data, { entity_id: ref })
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    entities() {
      return Object.values(entities)
        .map((e) => ({ id: e.entity_id, name: String(e.attributes.friendly_name ?? e.entity_id), domain: e.entity_id.split('.')[0] }))
        .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    },
    close() {
      unsub()
      conn.close()
    },
  }
}
