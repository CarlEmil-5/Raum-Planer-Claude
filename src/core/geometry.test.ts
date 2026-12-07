import { describe, expect, it } from 'vitest'
import { distToSegment, formatArea, formatLength, pointInPolygon, polygonArea, setLength, snapAngle, snapToGrid, snapToPoints } from './geometry'

describe('Geometrie', () => {
  it('rastet auf 5 cm ein', () => {
    expect(snapToGrid({ x: 1.024, y: 2.976 }, 0.05)).toEqual({ x: 1, y: 3 })
  })
  it('fängt nahe Punkte, ignoriert ferne', () => {
    expect(snapToPoints({ x: 1.02, y: 0 }, [{ x: 1, y: 0 }], 0.05)).toEqual({ x: 1, y: 0 })
    expect(snapToPoints({ x: 1.2, y: 0 }, [{ x: 1, y: 0 }], 0.05)).toBeNull()
  })
  it('richtet auf 45°-Schritte aus und behält die Länge', () => {
    const p = snapAngle({ x: 0, y: 0 }, { x: 3, y: 0.2 }, 45)
    expect(p.y).toBeCloseTo(0)
    expect(p.x).toBeCloseTo(Math.hypot(3, 0.2))
  })
  it('setzt eine exakte Länge in gleicher Richtung', () => {
    const b = setLength({ x: 0, y: 0 }, { x: 3, y: 4 }, 10)
    expect(b.x).toBeCloseTo(6)
    expect(b.y).toBeCloseTo(8)
  })
  it('berechnet Flächen unabhängig von der Umlaufrichtung', () => {
    const sq = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }]
    expect(polygonArea(sq)).toBeCloseTo(12)
    expect(polygonArea([...sq].reverse())).toBeCloseTo(12)
  })
  it('erkennt Punkte im Polygon', () => {
    const sq = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }]
    expect(pointInPolygon({ x: 2, y: 1 }, sq)).toBe(true)
    expect(pointInPolygon({ x: 5, y: 1 }, sq)).toBe(false)
  })
  it('misst den Abstand zu einer Strecke', () => {
    expect(distToSegment({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 2, y: 0 })).toBeCloseTo(1)
    expect(distToSegment({ x: 3, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 })).toBeCloseTo(1)
  })
  it('formatiert deutsch', () => {
    expect(formatLength(3.456)).toBe('346 cm')
    expect(formatLength(12.3)).toBe('12,30 m')
    expect(formatArea(12.345)).toBe('12,35 m²')
  })
})
