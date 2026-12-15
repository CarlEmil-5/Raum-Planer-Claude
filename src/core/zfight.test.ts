import { describe, expect, it } from 'vitest'
import { CATALOG, COPLANAR_GAP, furnitureParts } from './catalog'
import { coplanarClashes } from './zfight'

describe('Z-Fighting (flackernde Flächen)', () => {
  it('erkennt zwei deckungsgleiche Vorderseiten', () => {
    const a = { kind: 'box', x: 0, z: 0, y: 0, w: 1, d: 0.04, h: 1, tone: 'dark' } as const
    const b = { kind: 'box', x: 0, z: 0.015, y: 0.1, w: 0.8, d: 0.01, h: 0.8, tone: 'accent' } as const
    expect(coplanarClashes([a, b])).toEqual([{ a: 0, b: 1, face: '+z' }])
  })

  it('berührende Flächen (Rücken an Rücken) zählen nicht', () => {
    const a = { kind: 'box', x: 0, z: 0, y: 0, w: 1, d: 1, h: 1, tone: 'base' } as const
    const b = { kind: 'box', x: 0, z: 0, y: 1, w: 1, d: 1, h: 0.1, tone: 'soft' } as const
    expect(coplanarClashes([a, b])).toEqual([])
  })

  it('kein Möbel der Bibliothek hat deckungsgleiche Flächen, auch nicht in anderen Größen', () => {
    for (const item of CATALOG) {
      for (const k of [1, 0.7, 1.4]) {
        const size = { w: item.size.w * k, d: item.size.d * k, h: item.size.h }
        expect(coplanarClashes(furnitureParts(item.shape, size)), `${item.shape} ×${k}`).toEqual([])
      }
    }
  })

  it('das Bild liegt sichtbar vor dem Rahmen', () => {
    const [frame, picture] = furnitureParts('art', { w: 0.9, d: 0.04, h: 1.85 })
    expect(picture.z + picture.d / 2).toBeCloseTo(frame.z + frame.d / 2 + COPLANAR_GAP, 6)
  })
})
