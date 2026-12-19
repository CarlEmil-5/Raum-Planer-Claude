import { describe, expect, it } from 'vitest'
import { measureTargets, pathLength, snapMeasure } from './measure'
import { planSheet } from './planSvg'
import { createSampleHome } from './sample'
import { createFloor } from './model'

describe('Messen', () => {
  const floor = { ...createFloor('EG', 0), walls: [{ id: 'w', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.2, height: 2.5 }] }
  const t = measureTargets(floor)

  it('fängt an der Wandoberfläche statt in der Wandmitte', () => {
    const s = snapMeasure({ x: 2, y: 0.13 }, t, 0.1)
    expect(s.kind).toBe('edge')
    expect(s.point.y).toBeCloseTo(0.1)
    expect(s.point.x).toBeCloseTo(2)
  })

  it('Ecken haben Vorrang, weit weg bleibt der Punkt frei', () => {
    expect(snapMeasure({ x: 4.02, y: 0.11 }, t, 0.1)).toEqual({ point: { x: 4, y: 0.1 }, kind: 'corner' })
    expect(snapMeasure({ x: 2, y: 1 }, t, 0.1).kind).toBe('free')
  })

  it('summiert einen Messzug', () => {
    expect(pathLength([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }])).toBeCloseTo(7)
    expect(pathLength([{ x: 1, y: 1 }])).toBe(0)
  })
})

describe('Druckplan', () => {
  it('erzeugt ein A4-SVG mit Titel, Räumen und rundem Maßstab', () => {
    const home = createSampleHome()
    const { svg, scale } = planSheet(home.floors[0], { title: 'Beispiel & Co <1>' })
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('Beispiel &amp; Co &lt;1&gt;')
    expect(svg).toContain('Schlafzimmer')
    // Diele kommt dazu, Terrasse, Pooldeck und Garten zählen nicht
    expect(svg).toContain('Wohnfläche 99,00 m²')
    // Mit Garten, Pool, Teichgarten und Tierweide ist das Grundstück 30 × 26 m groß: Maßstab 1:200
    expect(scale).toBe(200)
    expect(svg).not.toContain('NaN')
  })

  it('kommt mit einer leeren Etage zurecht', () => {
    const { svg } = planSheet(createFloor('Keller', -1), { title: 'Leer' })
    expect(svg).not.toContain('NaN')
  })
})
