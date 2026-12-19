import { describe, expect, it } from 'vitest'
import { basinAt, enterLink, pathAt, walkLinks } from './climb'
import { createSampleHome } from './sample'
import { roomAt, solidSegments, collide } from './walk'

const home = createSampleHome()
const [eg, og, dach] = [...home.floors].sort((a, b) => a.level - b.level)

describe('Treppen und Pool begehen', () => {
  it('die gerade Treppe führt Stufe für Stufe vom Erdgeschoss ins Obergeschoss', () => {
    const link = walkLinks(home, eg).links.find((l) => l.kind === 'stairs')!
    expect(link.end).toEqual({ kind: 'floor', floorId: og.id })
    const hs = Array.from({ length: 101 }, (_, i) => pathAt(link, (link.length * i) / 100).height)
    expect(hs[0]).toBe(0)
    expect(hs[100]).toBeCloseTo(og.elevation - eg.elevation)
    // Nur aufwärts, in Stufen von höchstens 20 cm
    for (let i = 1; i < hs.length; i++) {
      expect(hs[i]).toBeGreaterThanOrEqual(hs[i - 1] - 1e-9)
      expect(hs[i] - hs[i - 1]).toBeLessThanOrEqual(0.2)
    }
    // Unten und oben steht man in einem Raum
    expect(roomAt(eg, pathAt(link, 0).pos)).toBeDefined()
    expect(roomAt(og, pathAt(link, link.length).pos)).toBeDefined()
  })

  it('oben kommt man auf derselben Treppe wieder herunter', () => {
    const link = walkLinks(home, og).links.find((l) => l.end.kind === 'floor' && l.end.floorId === og.id)!
    expect(link.start).toEqual({ kind: 'floor', floorId: eg.id })
    expect(pathAt(link, link.length).height).toBeCloseTo(0)
    expect(pathAt(link, 0).height).toBeCloseTo(eg.elevation - og.elevation)
  })

  it('die Wendeltreppe führt ins Dachgeschoss und endet neben dem Treppenauge', () => {
    const link = walkLinks(home, og).links.find((l) => l.kind === 'stairs' && l.start.kind === 'floor' && l.start.floorId === og.id)!
    expect(link.end).toEqual({ kind: 'floor', floorId: dach.id })
    const top = pathAt(link, link.length)
    expect(top.height).toBeCloseTo(dach.elevation - og.elevation)
    expect(roomAt(dach, top.pos)).toBeDefined()
    // Die Lauflinie steigt gleichmäßig und ohne Sprung über eine Stufe hinaus
    let last = 0
    for (let i = 0; i <= 200; i++) {
      const h = pathAt(link, (link.length * i) / 200).height
      expect(h - last).toBeLessThanOrEqual(0.2)
      expect(h).toBeGreaterThanOrEqual(last - 1e-9)
      last = h
    }
  })

  it('man steigt nur ein, wenn man auf die Treppe zugeht', () => {
    const { links } = walkLinks(home, eg)
    const link = links.find((l) => l.kind === 'stairs')!
    const { pos, tangent } = pathAt(link, 0)
    expect(enterLink(links, eg.id, null, pos, tangent)?.link.id).toBe(link.id)
    expect(enterLink(links, eg.id, null, pos, { x: -tangent.x, y: -tangent.y })).toBeUndefined()
    expect(enterLink(links, eg.id, null, { x: pos.x + 3, y: pos.y + 3 }, tangent)).toBeUndefined()
  })

  it('der Einstieg vor der Treppe ist trotz Treppengeländer erreichbar', () => {
    const { links } = walkLinks(home, eg)
    const link = links.find((l) => l.kind === 'stairs')!
    const { pos, tangent } = pathAt(link, 0)
    // Von 60 cm davor auf die Treppe zu laufen: man kommt bis in die Einstiegszone
    const from = { x: pos.x - tangent.x * 0.6, y: pos.y - tangent.y * 0.6 }
    const p = collide(from, { x: pos.x + tangent.x * 0.3, y: pos.y + tangent.y * 0.3 }, solidSegments(eg))
    expect(Math.hypot(p.x - pos.x, p.y - pos.y)).toBeLessThan(0.42)
  })

  it('die Stufen führen in den Pool und unten ins Becken', () => {
    const { links, basins } = walkLinks(home, eg)
    const link = links.find((l) => l.kind === 'pool')!
    expect(link.start).toEqual({ kind: 'floor', floorId: eg.id })
    expect(link.end.kind).toBe('basin')
    const bottom = pathAt(link, link.length)
    const pool = eg.furniture.find((f) => f.shape === 'pool')!
    expect(bottom.height).toBeCloseTo(-pool.size.h)
    const basin = basins[0]
    expect(basinAt(basins, basin.clamp(bottom.pos))).toBe(basin)
    // Am Rand oben steht man auf dem Gelände des Pooldecks
    expect(pathAt(link, 0).height).toBe(0)
    expect(roomAt(eg, pathAt(link, 0).pos)?.name).toBe('Pooldeck')
    // Im Becken bleibt man im Becken
    const far = basin.clamp({ x: pool.position.x + 50, y: pool.position.y + 50 })
    expect(basinAt(basins, { x: far.x - 0.01 * Math.sign(far.x - pool.position.x), y: far.y - 0.01 * Math.sign(far.y - pool.position.y) })).toBe(basin)
  })
})
