import { describe, expect, it } from 'vitest'
import { applyHomography, homography, isConvex, measureFloor, rectangleAspect } from './photo'

/** Projiziert einen Boden-Rechteck (w × d, in m) mit einer Lochkamera ins Bild. */
function photograph(w: number, d: number, opts: { f: number; height: number; dist: number; yaw: number; pitch: number; size: { w: number; h: number } }) {
  const { f, height, dist, yaw, pitch, size } = opts
  const corners = [
    [0, 0],
    [w, 0],
    [w, d],
    [0, d],
  ]
  return corners.map(([x, z]) => {
    // Welt: x rechts, y oben, z vom Betrachter weg; Kamera bei (w/2, height, -dist)
    let X = x - w / 2
    const Y = 0 - height
    let Z = z + dist
    // Drehung um die Hochachse (Gieren)
    ;[X, Z] = [X * Math.cos(yaw) - Z * Math.sin(yaw), X * Math.sin(yaw) + Z * Math.cos(yaw)]
    // Neigung nach unten
    const Yc = Y * Math.cos(pitch) + Z * Math.sin(pitch)
    const Zc = -Y * Math.sin(pitch) + Z * Math.cos(pitch)
    return { x: size.w / 2 + (f * X) / Zc, y: size.h / 2 - (f * Yc) / Zc }
  })
}

const size = { w: 4000, h: 3000 }

describe('Raum aus Foto', () => {
  it('erkennt das Seitenverhältnis eines schräg fotografierten Bodens', () => {
    for (const [w, d, yaw] of [
      [4, 3, 0.35],
      [5.2, 3.6, -0.5],
      [3, 4.5, 0.2],
    ]) {
      const pts = photograph(w, d, { f: 3000, height: 1.5, dist: 1, yaw, pitch: 0.55, size })
      const a = rectangleAspect(pts, size)
      expect(a).not.toBeNull()
      expect(a!.ratio).toBeCloseTo(w / d, 2)
      expect(a!.focal!).toBeCloseTo(3000, -1)
    }
  })

  it('berechnet Breite und Tiefe aus einer bekannten Kante', () => {
    const pts = photograph(4.2, 3.1, { f: 2800, height: 1.6, dist: 0.8, yaw: 0.4, pitch: 0.6, size })
    const m = measureFloor(pts, size, 4.2)!
    expect(m.estimated).toBe(true)
    expect(m.depth).toBeCloseTo(3.1, 1)
  })

  it('nutzt eine zweite bekannte Kante direkt und überträgt Punkte auf den Boden', () => {
    const pts = photograph(4, 3, { f: 3000, height: 1.5, dist: 1, yaw: 0.3, pitch: 0.5, size })
    const m = measureFloor(pts, size, 4, 3)!
    expect(m.estimated).toBe(false)
    const mid = photograph(4, 3, { f: 3000, height: 1.5, dist: 1, yaw: 0.3, pitch: 0.5, size })
    const p = applyHomography(m.toFloor, mid[2])
    expect(p.x).toBeCloseTo(4)
    expect(p.y).toBeCloseTo(3)
  })

  it('lehnt unbrauchbare Eingaben ab', () => {
    const cross = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ]
    expect(isConvex(cross)).toBe(false)
    expect(rectangleAspect(cross, size)).toBeNull()
    expect(measureFloor(cross, size, 0)).toBeNull()
  })

  it('löst eine Homografie zwischen zwei Vierecken', () => {
    const src = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 0, y: 1 },
    ]
    const dst = src.map((p) => ({ x: p.x * 3 + 1, y: p.y * 3 - 2 }))
    const H = homography(src, dst)!
    expect(applyHomography(H, { x: 1, y: 0.5 }).x).toBeCloseTo(4)
    expect(applyHomography(H, { x: 1, y: 0.5 }).y).toBeCloseTo(-0.5)
  })
})

describe('Rechteckiger Raum', () => {
  it('legt Raum und vier Wände an', async () => {
    const { addRectRoom } = await import('./commands')
    const { createHome } = await import('./model')
    const { exec, startHistory } = await import('./history')
    const home = createHome('T')
    const h = exec(startHistory(home), addRectRoom(home.floors[0].id, 'Kinderzimmer', { x: 1, y: 2 }, 4, 3, 'r1'))
    const f = h.present.floors[0]
    expect(f.walls).toHaveLength(4)
    expect(f.rooms[0].polygon[2]).toEqual({ x: 5, y: 5 })
  })
})
