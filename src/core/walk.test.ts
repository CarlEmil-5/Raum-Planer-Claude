import { describe, expect, it } from 'vitest'
import { dist } from './geometry'
import { createSampleHome } from './sample'
import { collide, panelInReach, panelSpots, roomAt, solidSegments, spawnPoint } from './walk'

const floor = createSampleHome().floors[0]
const segs = solidSegments(floor)

describe('Rundgang', () => {
  it('läuft nicht durch Wände', () => {
    // Vom Wohnzimmer nach Süden ins Schlafzimmer, aber nicht an der Tür (x = 4,2)
    const p = collide({ x: 1.5, y: 4.0 }, { x: 1.5, y: 5.2 }, segs)
    expect(p.y).toBeLessThan(4.5 - 0.06)
    expect(roomAt(floor, p)?.name).toBe('Wohnen & Essen')
  })

  it('geht durch Türen hindurch', () => {
    const p = collide({ x: 4.2, y: 4.0 }, { x: 4.2, y: 5.2 }, segs)
    expect(p.y).toBeCloseTo(5.2)
    expect(roomAt(floor, p)?.name).toBe('Schlafzimmer')
  })

  it('gleitet an Wänden entlang statt stehen zu bleiben', () => {
    const p = collide({ x: 1, y: 0.5 }, { x: 2, y: -0.5 }, segs)
    expect(p.x).toBeGreaterThan(1.8)
    expect(p.y).toBeGreaterThan(0.15)
  })

  it('startet in jedem Raum innerhalb des Raums mit Abstand zu Wänden', () => {
    for (const r of floor.rooms) {
      const s = spawnPoint(r, floor)
      expect(roomAt(floor, s.pos)?.id).toBe(r.id)
      const stuck = collide(s.pos, s.pos, segs)
      expect(dist(stuck, s.pos)).toBeLessThan(0.01)
    }
  })

  it('das Hauspanel im Flur hat einen Standplatz im Flur, mit Blick aufs Panel', () => {
    const [spot] = panelSpots(floor)
    expect(spot).toBeDefined()
    expect(roomAt(floor, spot.stand)?.name).toBe('Flur')
    // Blick zeigt zur Wand hin (Panel liegt vor einem)
    expect(spot.stand.x + Math.sin(spot.heading) * 0.75).toBeCloseTo(spot.point.x, 5)
    expect(spot.stand.y + Math.cos(spot.heading) * 0.75).toBeCloseTo(spot.point.y, 5)
    // Vom Standplatz aus erreichbar
    expect(collide(spot.stand, spot.stand, segs)).toEqual(spot.stand)
  })

  it('das Hauspanel ist nur in der Nähe und nicht durch die Wand erreichbar', () => {
    const [spot] = panelSpots(floor)
    expect(panelInReach(floor, spot.stand)?.id).toBe(spot.id)
    expect(panelInReach(floor, { x: 9.6, y: 3.4 })).toBeUndefined()
    // Direkt hinter der Wand im Arbeitszimmer: nah, aber nicht erreichbar
    expect(panelInReach(floor, { x: 7.8, y: 4.9 })).toBeUndefined()
  })

  it('wer den Flur betritt, hat das Hauspanel im Blick', () => {
    const flur = floor.rooms.find((r) => r.name === 'Flur')!
    const start = spawnPoint(flur, floor)
    const [spot] = panelSpots(floor)
    const want = Math.atan2(spot.point.x - start.pos.x, spot.point.y - start.pos.y)
    const off = Math.abs(Math.atan2(Math.sin(want - start.heading), Math.cos(want - start.heading)))
    // innerhalb des halben Blickfelds (mind. 85° breit)
    expect(off).toBeLessThan((40 * Math.PI) / 180)
  })
})
