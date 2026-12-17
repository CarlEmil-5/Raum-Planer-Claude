import { describe, expect, it } from 'vitest'
import { fromEntity, toService } from './haMapping'

const e = (entity_id: string, state: string, attributes: Record<string, unknown> = {}) => ({ entity_id, state, attributes, last_changed: '2026-12-17T10:00:00Z' })

describe('Home Assistant: Zustände', () => {
  it('übersetzt Licht, Rollladen, Klima, Steckdose, Fernseher und Melder', () => {
    expect(fromEntity('light', e('light.k', 'on', { brightness: 128 }))).toEqual({ kind: 'light', on: true, brightness: 50 })
    expect(fromEntity('cover', e('cover.w', 'closing', { current_position: 40 }))).toEqual({ kind: 'cover', position: 40, target: 0 })
    expect(fromEntity('cover', e('cover.w', 'closed'))).toEqual({ kind: 'cover', position: 0, target: null })
    expect(fromEntity('heater', e('climate.b', 'heat', { temperature: 22.5, current_temperature: 20.1 }))).toEqual({ kind: 'heater', on: true, target: 22.5, current: 20.1 })
    expect(fromEntity('ac', e('climate.s', 'off', { temperature: 24 }))).toMatchObject({ on: false, target: 24 })
    expect(fromEntity('outlet', e('switch.s', 'on'))).toEqual({ kind: 'outlet', on: true })
    expect(fromEntity('media', e('media_player.tv', 'playing'))).toEqual({ kind: 'media', on: true })
    expect(fromEntity('contact', e('binary_sensor.f', 'on'))).toEqual({ kind: 'contact', active: true, since: Date.parse('2026-12-17T10:00:00Z') })
  })

  it('nicht erreichbare Geräte zeigen den Grundzustand', () => {
    expect(fromEntity('light', e('light.k', 'unavailable'))).toEqual({ kind: 'light', on: false, brightness: 80 })
    expect(fromEntity('outlet', undefined)).toEqual({ kind: 'outlet', on: false })
  })
})

describe('Home Assistant: Befehle', () => {
  it('ruft die passenden Dienste auf', () => {
    expect(toService('light', 'light.k', { type: 'set_brightness', value: 30 })).toEqual({ domain: 'light', service: 'turn_on', data: { brightness_pct: 30 } })
    expect(toService('light', 'light.k', { type: 'set_brightness', value: 0 })).toEqual({ domain: 'light', service: 'turn_off' })
    expect(toService('outlet', 'switch.s', { type: 'toggle' })).toEqual({ domain: 'switch', service: 'toggle' })
    expect(toService('cover', 'cover.w', { type: 'close' })).toEqual({ domain: 'cover', service: 'close_cover' })
    expect(toService('cover', 'cover.w', { type: 'set_position', value: 35 })).toEqual({ domain: 'cover', service: 'set_cover_position', data: { position: 35 } })
    expect(toService('heater', 'climate.b', { type: 'set_temperature', value: 21 })).toEqual({ domain: 'climate', service: 'set_temperature', data: { temperature: 21, hvac_mode: 'heat' } })
    expect(toService('ac', 'climate.s', { type: 'toggle' }, { kind: 'ac', on: true, target: 22, current: 25 })).toEqual({ domain: 'climate', service: 'turn_off' })
    expect(toService('smoke', 'binary_sensor.r', { type: 'toggle' })).toBeUndefined()
  })
})
