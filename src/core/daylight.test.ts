import { describe, expect, it } from 'vitest'
import { atHour, daylightAt, formatHour } from './daylight'

describe('Tageslicht', () => {
  it('Mittags steht die Sonne im Süden und hoch, nachts unter dem Horizont', () => {
    const noon = daylightAt(new Date(Date.UTC(2026, 5, 21, 11, 20)))
    expect(noon.elevation).toBeGreaterThan(55)
    expect(noon.dir.z).toBeGreaterThan(0.3) // Süden = +z
    expect(Math.abs(noon.dir.x)).toBeLessThan(0.2)
    expect(noon.sun).toBe(1)
    const night = daylightAt(new Date(Date.UTC(2026, 11, 17, 23, 0)))
    expect(night.elevation).toBeLessThan(-30)
    expect(night.sun).toBe(0)
    expect(night.sky).toBeCloseTo(0.1)
  })

  it('Morgens im Osten, abends im Westen und warm', () => {
    const morning = daylightAt(new Date(Date.UTC(2026, 5, 21, 5, 0)))
    const evening = daylightAt(new Date(Date.UTC(2026, 5, 21, 19, 0)))
    expect(morning.dir.x).toBeGreaterThan(0.5)
    expect(evening.dir.x).toBeLessThan(-0.5)
    expect(evening.warm).toBeGreaterThan(0.5)
    const len = Math.hypot(evening.dir.x, evening.dir.y, evening.dir.z)
    expect(len).toBeCloseTo(1)
  })

  it('Uhrzeit-Helfer', () => {
    expect(formatHour(18.5)).toBe('18:30')
    expect(formatHour(7)).toBe('07:00')
    const d = atHour(6.25, new Date(2026, 0, 1, 12))
    expect([d.getHours(), d.getMinutes()]).toEqual([6, 15])
  })
})
