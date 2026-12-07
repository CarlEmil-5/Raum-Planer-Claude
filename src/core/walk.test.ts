import { describe, expect, it } from 'vitest'
import { dist } from './geometry'
import { createSampleHome } from './sample'
import { collide, roomAt, solidSegments, spawnPoint } from './walk'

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
})
