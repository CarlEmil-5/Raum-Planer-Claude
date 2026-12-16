import { describe, expect, it, vi } from 'vitest'
import { createSampleHome, SAMPLE_DEVICE_STATES } from '../../core/sample'
import { createDemoProvider } from './demo'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('Demo-Geräte', () => {
  it('belegt vor, auch wenn das Gerät schon gelesen wurde, aber nie nach dem Schalten', () => {
    const p = createDemoProvider(memory())
    expect(p.get('light.a', 'light')).toMatchObject({ on: false })
    p.seed!('light.a', { kind: 'light', on: true, brightness: 60 })
    expect(p.get('light.a', 'light')).toMatchObject({ on: true, brightness: 60 })
    p.send('light.a', 'light', { type: 'turn_off' })
    p.seed!('light.a', { kind: 'light', on: true, brightness: 60 })
    expect(p.get('light.a', 'light')).toMatchObject({ on: false })
  })

  it('merkt sich geschaltete Zustände über einen Neustart, nur gelesene nicht', () => {
    const store = memory()
    const p = createDemoProvider(store)
    p.get('light.nur-gelesen', 'light')
    p.send('light.b', 'light', { type: 'set_brightness', value: 40 })
    const again = createDemoProvider(store)
    expect(again.get('light.b', 'light')).toMatchObject({ on: true, brightness: 40 })
    again.seed!('light.nur-gelesen', { kind: 'light', on: true, brightness: 90 })
    expect(again.get('light.nur-gelesen', 'light')).toMatchObject({ on: true })
  })

  it('merkt sich Steckdosen und Fernseher über einen Neustart', () => {
    const store = memory()
    const p = createDemoProvider(store)
    p.send('switch.s', 'outlet', { type: 'turn_on' })
    p.send('media_player.t', 'media', { type: 'toggle' })
    const again = createDemoProvider(store)
    expect(again.get('switch.s', 'outlet')).toEqual({ kind: 'outlet', on: true })
    expect(again.get('media_player.t', 'media')).toEqual({ kind: 'media', on: true })
  })

  it('fährt Rollläden in Echtzeit und meldet Änderungen', () => {
    vi.useFakeTimers()
    const p = createDemoProvider(memory())
    const seen = vi.fn()
    p.subscribe(seen)
    p.send('cover.c', 'cover', { type: 'close' })
    vi.advanceTimersByTime(3000)
    expect(p.get('cover.c', 'cover')).toMatchObject({ kind: 'cover' })
    const mid = p.get('cover.c', 'cover')
    expect(mid.kind === 'cover' && mid.position).toBeCloseTo(50, 0)
    vi.advanceTimersByTime(4000)
    expect(p.get('cover.c', 'cover')).toEqual({ kind: 'cover', position: 0, target: null })
    expect(seen.mock.calls.length).toBeGreaterThan(30)
    vi.useRealTimers()
  })

  it('Heizung: Temperatur steigt in Echtzeit zur Solltemperatur und bleibt über einen Neustart', () => {
    vi.useFakeTimers()
    const store = memory()
    const p = createDemoProvider(store)
    p.send('climate.h', 'heater', { type: 'set_temperature', value: 19 })
    expect(p.get('climate.h', 'heater')).toMatchObject({ on: true, target: 19, current: 17 })
    vi.advanceTimersByTime(10_000)
    const mid = p.get('climate.h', 'heater')
    expect(mid.kind === 'heater' && mid.current).toBeCloseTo(18, 0)
    vi.advanceTimersByTime(20_000)
    expect(p.get('climate.h', 'heater')).toEqual({ kind: 'heater', on: true, target: 19, current: 19 })
    expect(createDemoProvider(store).get('climate.h', 'heater')).toMatchObject({ on: true, target: 19 })
    vi.useRealTimers()
  })

  it('Vorbelegung der Beispielwohnung passt zu ihren Schaltern', () => {
    const names = new Set(createSampleHome().floors[0].fixtures.map((f) => f.name))
    for (const n of Object.keys(SAMPLE_DEVICE_STATES)) expect(names.has(n)).toBe(true)
  })
})
