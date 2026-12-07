import { describe, expect, it } from 'vitest'
import { addFloor, addRoom, addWall, deleteElement, setWallLength } from './commands'
import { exec, redo, startHistory, undo } from './history'
import { createHome, Home } from './model'

const t0 = new Date('2026-12-07T20:00:00Z')

describe('Befehle und Verlauf', () => {
  it('legt Wände an und erhöht die Revision', () => {
    const home = createHome('Test', t0)
    const f = home.floors[0].id
    const h = exec(startHistory(home), addWall(f, { x: 0, y: 0 }, { x: 4, y: 0 }, 'w1'), t0)
    expect(h.present.floors[0].walls).toHaveLength(1)
    expect(h.present.revision).toBe(1)
    expect(() => Home.parse(h.present)).not.toThrow()
  })

  it('setzt eine nachgemessene Länge und zieht angeschlossene Wände mit', () => {
    const home = createHome('Test', t0)
    const f = home.floors[0].id
    let h = startHistory(home)
    h = exec(h, addWall(f, { x: 0, y: 0 }, { x: 4, y: 0 }, 'w1'))
    h = exec(h, addWall(f, { x: 4, y: 0 }, { x: 4, y: 3 }, 'w2'))
    h = exec(h, setWallLength(f, 'w1', 4.37))
    const [w1, w2] = h.present.floors[0].walls
    expect(w1.b.x).toBeCloseTo(4.37)
    expect(w2.a.x).toBeCloseTo(4.37)
    expect(w2.b).toEqual({ x: 4, y: 3 })
  })

  it('macht rückgängig und wiederholt, Revision steigt weiter', () => {
    const home = createHome('Test', t0)
    const f = home.floors[0].id
    let h = exec(startHistory(home), addRoom(f, 'Küche', [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }]))
    h = undo(h)
    expect(h.present.floors[0].rooms).toHaveLength(0)
    expect(h.present.revision).toBe(2)
    h = redo(h)
    expect(h.present.floors[0].rooms[0].name).toBe('Küche')
    expect(h.present.revision).toBe(3)
  })

  it('löscht Öffnungen zusammen mit ihrer Wand', () => {
    const home = createHome('Test', t0)
    const f = home.floors[0]
    f.walls.push({ id: 'w1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.12, height: 2.5 })
    f.openings.push({ id: 'o1', wallId: 'w1', kind: 'door', offset: 1, width: 0.9, height: 2, sill: 0 })
    const h = exec(startHistory(home), deleteElement(f.id, 'wall', 'w1'))
    expect(h.present.floors[0].openings).toHaveLength(0)
  })

  it('sortiert Etagen nach Ebene', () => {
    const home = createHome('Test', t0)
    let h = exec(startHistory(home), addFloor('1. OG', 1))
    h = exec(h, addFloor('Keller', -1))
    expect(h.present.floors.map((x) => x.level)).toEqual([-1, 0, 1])
  })
})
