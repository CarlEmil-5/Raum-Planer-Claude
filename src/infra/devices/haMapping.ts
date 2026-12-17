import { defaultState, type DeviceAction, type DeviceKind, type DeviceState } from '../../core/devices'

/**
 * Übersetzung zwischen Home Assistant und dem Gerätemodell der App, ohne Netz (getestet).
 * Zustände kommen aus der WebSocket-API (state + attributes), Befehle gehen als Dienstaufruf zurück.
 */

export interface HaEntity {
  entity_id: string
  state: string
  attributes: Record<string, unknown>
  last_changed?: string
}

export interface HaServiceCall {
  domain: string
  service: string
  data?: Record<string, unknown>
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const OFFLINE = new Set(['unavailable', 'unknown'])

/** Zustand in der App aus einer Home-Assistant-Entität; nicht erreichbar → Grundzustand */
export function fromEntity(kind: DeviceKind, e: HaEntity | undefined): DeviceState {
  if (!e || OFFLINE.has(e.state)) return defaultState(kind)
  const a = e.attributes
  switch (kind) {
    case 'light': {
      const b = num(a.brightness)
      return { kind, on: e.state === 'on', brightness: b !== undefined ? Math.max(1, Math.round((b / 255) * 100)) : 100 }
    }
    case 'cover': {
      const position = num(a.current_position) ?? (e.state === 'closed' ? 0 : 100)
      return { kind, position, target: e.state === 'opening' ? 100 : e.state === 'closing' ? 0 : null }
    }
    case 'heater':
    case 'ac': {
      const target = num(a.temperature) ?? num(a.target_temp_low) ?? 21
      return { kind, on: e.state !== 'off', target, current: num(a.current_temperature) ?? target }
    }
    case 'media':
      return { kind, on: !['off', 'standby', 'idle'].includes(e.state) }
    case 'outlet':
      return { kind, on: e.state === 'on' }
    case 'contact':
    case 'smoke':
    case 'motion': {
      const since = e.last_changed ? Date.parse(e.last_changed) : NaN
      return { kind, active: e.state === 'on', since: e.state === 'on' && Number.isFinite(since) ? since : null }
    }
  }
}

/** Dienstaufruf für einen Befehl. Melder lassen sich nicht schalten (undefined). */
export function toService(kind: DeviceKind, entityId: string, action: DeviceAction, current?: DeviceState): HaServiceCall | undefined {
  const domain = entityId.split('.')[0]
  const simple = (service: string): HaServiceCall => ({ domain, service })
  if (kind === 'contact' || kind === 'smoke' || kind === 'motion') return undefined
  if (kind === 'cover') {
    switch (action.type) {
      case 'open':
      case 'turn_on':
        return simple('open_cover')
      case 'close':
      case 'turn_off':
        return simple('close_cover')
      case 'stop':
        return simple('stop_cover')
      case 'toggle':
        return simple('toggle')
      case 'set_position':
        return { domain, service: 'set_cover_position', data: { position: Math.round(action.value) } }
      default:
        return undefined
    }
  }
  if (kind === 'heater' || kind === 'ac') {
    if (action.type === 'set_temperature') return { domain, service: 'set_temperature', data: { temperature: action.value, hvac_mode: kind === 'heater' ? 'heat' : 'cool' } }
    const on = action.type === 'turn_on' || (action.type === 'toggle' && !(current && 'on' in current && current.on))
    if (action.type === 'turn_on' || action.type === 'turn_off' || action.type === 'toggle') return simple(on ? 'turn_on' : 'turn_off')
    return undefined
  }
  if (kind === 'light' && action.type === 'set_brightness') return action.value <= 0 ? simple('turn_off') : { domain, service: 'turn_on', data: { brightness_pct: Math.round(action.value) } }
  if (action.type === 'toggle' || action.type === 'turn_on' || action.type === 'turn_off') return simple(action.type)
  return undefined
}

/** Passende Home-Assistant-Bereiche (Domains) je Geräteart, für die Auswahl beim Verknüpfen */
export const DOMAINS: Record<DeviceKind, string[]> = {
  light: ['light'],
  cover: ['cover'],
  heater: ['climate'],
  ac: ['climate'],
  outlet: ['switch', 'input_boolean'],
  media: ['media_player'],
  contact: ['binary_sensor'],
  smoke: ['binary_sensor'],
  motion: ['binary_sensor'],
}
