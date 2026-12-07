import { describe, expect, it } from 'vitest'
import { checkFit, penetration } from './fit'
import type { Floor, Furniture } from './model'
import { createSampleHome } from './sample'

/** Ein Raum 4 × 3 m mit Tür in der unteren Wand (Mitte bei x = 2, schlägt nach innen auf) */
function room(furniture: Furniture[]): Floor {
  const t = 0.2
  const walls = [
    { id: 'w1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: t, height: 2.5 },
    { id: 'w2', a: { x: 4, y: 0 }, b: { x: 4, y: 3 }, thickness: t, height: 2.5 },
    // von rechts nach links, damit die Normale (−u.y, u.x) nach innen (−y) zeigt
    { id: 'w3', a: { x: 4, y: 3 }, b: { x: 0, y: 3 }, thickness: t, height: 2.5 },
    { id: 'w4', a: { x: 0, y: 3 }, b: { x: 0, y: 0 }, thickness: t, height: 2.5 },
  ]
  return {
    id: 'f',
    name: 'EG',
    level: 0,
    elevation: 0,
    walls,
    openings: [{ id: 'd1', wallId: 'w3', kind: 'door', offset: 2, width: 0.9, height: 2, sill: 0 }],
    rooms: [{ id: 'r', name: 'Zimmer', polygon: [{ x: 0.1, y: 0.1 }, { x: 3.9, y: 0.1 }, { x: 3.9, y: 2.9 }, { x: 0.1, y: 2.9 }] }],
    furniture,
    fixtures: [],
  }
}

const item = (id: string, shape: string, x: number, y: number, w: number, d: number, rotation = 0): Furniture => ({ id, name: id, shape, position: { x, y }, rotation, size: { w, d, h: 1 }, note: '' })

describe('Passt-Prüfung', () => {
  it('Trennachsen-Test misst die Eindringtiefe', () => {
    const a = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]
    const b = a.map((p) => ({ x: p.x + 0.8, y: p.y }))
    const c = a.map((p) => ({ x: p.x + 1.5, y: p.y }))
    expect(penetration(a, b)).toBeCloseTo(0.2)
    expect(penetration(a, c)).toBe(0)
  })

  it('leerer Raum und gut gestellte Möbel sind in Ordnung', () => {
    expect(checkFit(room([]))).toEqual([])
    expect(checkFit(room([item('sofa', 'sofa', 2, 0.6, 2, 0.9)]))).toEqual([])
  })

  it('findet Überschneidungen, Stühle am Tisch sind erlaubt', () => {
    const issues = checkFit(room([item('a', 'box', 1, 1.2, 1, 1), item('b', 'box', 1.6, 1.2, 1, 1)]))
    expect(issues.map((i) => i.kind)).toContain('overlap')
    const ok = checkFit(room([item('t', 'table', 2, 1.2, 1.6, 0.9), item('c', 'chair', 2, 1.6, 0.45, 0.52)]))
    expect(ok.filter((i) => i.kind === 'overlap')).toEqual([])
  })

  it('findet Möbel in der Wand und vor der Tür', () => {
    const inWall = checkFit(room([item('s', 'box', 0.15, 1.5, 0.4, 0.4)]))
    expect(inWall.map((i) => i.kind)).toContain('wall')
    const atDoor = checkFit(room([item('k', 'box', 2, 2.5, 0.6, 0.6)]))
    expect(atDoor.find((i) => i.kind === 'door')?.openingId).toBe('d1')
  })

  it('verlangt Platz vor dem Schrank und erkennt abgeschnittene Bereiche', () => {
    // Schrank an der oberen Wand, Kommode 40 cm davor
    const tight = checkFit(room([item('wr', 'wardrobe', 1, 0.4, 1, 0.6), item('x', 'box', 1, 1.0, 1, 0.4)]))
    expect(tight.find((i) => i.kind === 'front')?.furnitureIds).toEqual(['wr'])
    // Eine Wand aus Kisten quer durch den Raum schneidet die linke Hälfte von der Tür ab
    const wall = [0.4, 1.0, 1.6, 2.2, 2.8].map((y) => item(`b${y}`, 'box', 2.7, y, 0.4, 0.6))
    const cut = checkFit(room([...wall, item('far', 'box', 3.5, 1.5, 0.3, 0.3)]))
    expect(cut.some((i) => i.kind === 'reach' && i.furnitureIds[0] === 'far')).toBe(true)
  })

  it('die Beispielwohnung ist stimmig eingerichtet', () => {
    const home = createSampleHome()
    const issues = checkFit(home.floors[0])
    expect(issues.map((i) => i.message)).toEqual([])
  })

  it('ein zugestellter Durchgang meldet den ganzen Raum als nicht erreichbar', () => {
    const f = createSampleHome().floors[0]
    // Kommode quer in die Schlafzimmertür (Wand y = 4,5, Tür bei x = 4,2)
    const blocked = { ...f, furniture: [...f.furniture, item('k', 'box', 4.2, 4.4, 1.3, 0.8)] }
    const issues = checkFit(blocked)
    expect(issues.some((i) => i.kind === 'door')).toBe(true)
    expect(issues.some((i) => i.key.startsWith('reach-room:') && i.message.startsWith('Schlafzimmer'))).toBe(true)
  })
})
