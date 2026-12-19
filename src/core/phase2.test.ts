import { describe, expect, it } from 'vitest'
import { CATALOG, footprint, furnitureParts } from './catalog'
import { addFurniture, addOpening, addRoom, addWall, moveVertex, setWallLength, updateFurniture, updateOpening } from './commands'
import { projectOnSegment, wallPieces } from './geometry'
import { exec, startHistory } from './history'
import { createHome, Home } from './model'
import { createSampleHome } from './sample'

const square = () => {
  const home = createHome('Test')
  const f = home.floors[0].id
  let h = startHistory(home)
  h = exec(h, addWall(f, { x: 0, y: 0 }, { x: 4, y: 0 }, 'w1'))
  h = exec(h, addWall(f, { x: 4, y: 0 }, { x: 4, y: 3 }, 'w2'))
  h = exec(h, addRoom(f, 'Küche', [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }], 'r1'))
  return { h, f }
}

describe('Wände mit Öffnungen', () => {
  it('ohne Öffnung bleibt die Wand ein Stück', () => {
    expect(wallPieces(4, 2.5, [])).toEqual([{ from: 0, to: 4, bottom: 0, top: 2.5 }])
  })

  it('zerlegt Tür und Fenster in Wandstücke, Sturz und Brüstung', () => {
    const p = wallPieces(4, 2.5, [
      { offset: 1, width: 1, sill: 0, height: 2 },
      { offset: 3, width: 1, sill: 0.9, height: 1.2 },
    ])
    expect(p).toEqual([
      { from: 0, to: 0.5, bottom: 0, top: 2.5 },
      { from: 0.5, to: 1.5, bottom: 2, top: 2.5 },
      { from: 1.5, to: 2.5, bottom: 0, top: 2.5 },
      { from: 2.5, to: 3.5, bottom: 0, top: 0.9 },
      { from: 2.5, to: 3.5, bottom: 2.1, top: 2.5 },
      { from: 3.5, to: 4, bottom: 0, top: 2.5 },
    ])
  })

  it('begrenzt Öffnungen auf die Wand und überspringt Überlappungen sauber', () => {
    const p = wallPieces(2, 2.5, [
      { offset: 0.2, width: 1, sill: 0, height: 3 },
      { offset: 0.6, width: 0.4, sill: 0, height: 3 },
    ])
    expect(p).toEqual([{ from: 0.8, to: 2, bottom: 0, top: 2.5 }])
  })

  it('projiziert Punkte auf eine Wand', () => {
    const r = projectOnSegment({ x: 1.5, y: 0.3 }, { x: 0, y: 0 }, { x: 4, y: 0 })
    expect(r.along).toBeCloseTo(1.5)
    expect(r.dist).toBeCloseTo(0.3)
    expect(r.length).toBe(4)
  })
})

describe('Räume folgen den Wänden', () => {
  it('eine verschobene Ecke nimmt Wände und Raumecken mit', () => {
    const { h, f } = square()
    const next = exec(h, moveVertex(f, { x: 4, y: 0 }, { x: 5, y: 0 })).present.floors[0]
    expect(next.walls[0].b).toEqual({ x: 5, y: 0 })
    expect(next.walls[1].a).toEqual({ x: 5, y: 0 })
    expect(next.rooms[0].polygon[1]).toEqual({ x: 5, y: 0 })
  })

  it('auch beim Nachmessen einer Wandlänge', () => {
    const { h, f } = square()
    const next = exec(h, setWallLength(f, 'w1', 4.5)).present.floors[0]
    expect(next.rooms[0].polygon[1].x).toBeCloseTo(4.5)
  })

  it('Öffnungen bleiben in einer kürzer gewordenen Wand', () => {
    const { h: h0, f } = square()
    let h = exec(h0, addOpening(f, { wallId: 'w1', kind: 'door', offset: 3.5, width: 0.9, height: 2, sill: 0 }, 'o1'))
    h = exec(h, setWallLength(f, 'w1', 2))
    const o = h.present.floors[0].openings[0]
    expect(o.offset + o.width / 2).toBeLessThanOrEqual(2 + 1e-9)
  })
})

describe('Türen, Fenster und Möbel', () => {
  it('setzt eine Tür in eine Wand und ändert sie', () => {
    const { h: h0, f } = square()
    let h = exec(h0, addOpening(f, { wallId: 'w1', kind: 'door', offset: 0.1, width: 0.9, height: 2, sill: 0 }, 'o1'))
    expect(h.present.floors[0].openings[0].offset).toBeCloseTo(0.45)
    h = exec(h, updateOpening(f, 'o1', { width: 1.2 }))
    expect(h.present.floors[0].openings[0].width).toBe(1.2)
  })

  it('ignoriert Öffnungen für unbekannte Wände', () => {
    const { h, f } = square()
    expect(exec(h, addOpening(f, { wallId: 'x', kind: 'window', offset: 1, width: 1, height: 1, sill: 1 }))).toBe(h)
  })

  it('stellt Möbel auf, verschiebt und dreht sie', () => {
    const { h: h0, f } = square()
    let h = exec(h0, addFurniture(f, { name: 'Sofa', shape: 'sofa', size: { w: 2, d: 0.9, h: 0.8 }, position: { x: 2, y: 1 }, rotation: 0, note: '' }, 'm1'))
    h = exec(h, updateFurniture(f, 'm1', { position: { x: 1, y: 1 }, rotation: 90 }))
    const m = h.present.floors[0].furniture[0]
    expect(m.position).toEqual({ x: 1, y: 1 })
    expect(m.rotation).toBe(90)
  })

  it('jede Bibliotheksvorlage ergibt Teile innerhalb ihrer Maße', () => {
    for (const item of CATALOG) {
      const parts = furnitureParts(item.shape, item.size)
      expect(parts.length).toBeGreaterThan(0)
      for (const p of parts) {
        expect(Math.abs(p.x) + p.w / 2).toBeLessThanOrEqual(item.size.w / 2 + 0.011)
        expect(Math.abs(p.z) + p.d / 2).toBeLessThanOrEqual(item.size.d / 2 + 0.011)
        expect(p.y + p.h).toBeLessThanOrEqual(item.size.h + 0.011)
      }
    }
  })

  it('berechnet den gedrehten Umriss', () => {
    const pts = footprint({ x: 0, y: 0 }, 90, 2, 1)
    expect(pts[0].x).toBeCloseTo(0.5)
    expect(pts[0].y).toBeCloseTo(-1)
  })
})

describe('Beispielwohnung', () => {
  it('ist ein gültiges Haus mit Räumen, Öffnungen und Möbeln', () => {
    const home = createSampleHome()
    expect(() => Home.parse(home)).not.toThrow()
    const f = home.floors[0]
    // Sieben Innenräume, Terrasse, Pooldeck, Garten, Teichgarten und Tierweide; darüber Obergeschoss und Dachterrasse
    expect(f.rooms).toHaveLength(12)
    expect(home.floors.map((x) => x.name)).toEqual(['Erdgeschoss', 'Obergeschoss', 'Dachterrasse'])
    expect(f.openings.length).toBeGreaterThanOrEqual(12)
    expect(f.furniture.length).toBeGreaterThan(20)
  })
})

describe('Platz für neue Möbel', () => {
  it('nimmt den gewählten Raum, sonst den größten', async () => {
    const { placementPoint } = await import('../app/store')
    const f = createSampleHome().floors[0]
    const kitchen = f.rooms.find((r) => r.name === 'Küche')!
    expect(placementPoint(f, { kind: 'room', id: kitchen.id })).toEqual({ x: 8, y: 1.5 })
    expect(placementPoint(f, null)).toEqual({ x: 3, y: 2.25 })
  })
})
