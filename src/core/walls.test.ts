import { describe, expect, it } from 'vitest'
import { WALL_SEAM, wallEndExtensions, wallEndJoined } from './structures'
import type { Wall } from './model'

const w = (id: string, ax: number, ay: number, bx: number, by: number, thickness = 0.3): Wall => ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness, height: 2.5 })

describe('Wandenden', () => {
  it('verlängert Ecken um die halbe Stärke, gerade Fortsetzungen nur minimal', () => {
    const ends = wallEndExtensions([w('a', 0, 0, 2, 0), w('b', 2, 0, 5, 0), w('c', 5, 0, 5, 3)])
    expect(ends.get('a')).toEqual([0.15, WALL_SEAM])
    expect(ends.get('b')).toEqual([WALL_SEAM, 0.15])
    expect(ends.get('c')).toEqual([0.15, 0.15])
  })

  it('am Stoß bleibt die Stirnseite verdeckt in der durchgehenden Wand', () => {
    // Innenwand trifft mitten auf eine Außenwand, und eine Außenwand auf zwei gerade fortgesetzte Stücke
    const ends = wallEndExtensions([w('aussen', 0, 0, 10, 0), w('innen', 6, 0, 6, 3, 0.12), w('o1', 10, 0, 10, 1.5), w('o2', 10, 1.5, 10, 3), w('fluegel', 10, 1.5, 14, 1.5)])
    expect(ends.get('innen')![0]).toBeCloseTo(0.06, 6)
    expect(ends.get('fluegel')![0]).toBeCloseTo(0.146, 6)
    expect(ends.get('fluegel')![0]).toBeLessThan(0.15)
  })
  it('erkennt angeschlossene und freie Wandenden', () => {
    const j = wallEndJoined([w('a', 0, 0, 4, 0), w('b', 4, 0, 4, 3), w('frei', 2, 0, 2, 1.5, 0.12)])
    expect(j.get('a')).toEqual([false, true])
    expect(j.get('b')).toEqual([true, false])
    expect(j.get('frei')).toEqual([true, false])
  })
})
