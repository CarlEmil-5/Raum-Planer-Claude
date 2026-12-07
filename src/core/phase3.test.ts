import { describe, expect, it } from 'vitest'
import { calibrateUnderlay, setUnderlay, updateUnderlay } from './commands'
import { exec, startHistory } from './history'
import { migrateHome } from './migrate'
import { createHome, SCHEMA_VERSION } from './model'

const withUnderlay = () => {
  const home = createHome('Test')
  const f = home.floors[0].id
  const h = exec(
    startHistory(home),
    setUnderlay(f, { assetId: 'a1', origin: { x: 0, y: 0 }, metersPerPx: 0.01, width: 1000, height: 800, opacity: 0.5, visible: true }),
  )
  return { h, f }
}

describe('Grundriss-Vorlage', () => {
  it('setzt den Maßstab über eine bekannte Strecke und hält den ersten Punkt fest', () => {
    const { h, f } = withUnderlay()
    // Strecke im Plan 2 m lang, in Wirklichkeit 4 m → Bild doppelt so groß
    const next = exec(h, calibrateUnderlay(f, { x: 1, y: 1 }, { x: 3, y: 1 }, 4)).present.floors[0].underlay!
    expect(next.metersPerPx).toBeCloseTo(0.02)
    expect(next.origin.x).toBeCloseTo(-1)
    expect(next.origin.y).toBeCloseTo(-1)
  })

  it('ignoriert ungültige Kalibrierungen', () => {
    const { h, f } = withUnderlay()
    expect(exec(h, calibrateUnderlay(f, { x: 1, y: 1 }, { x: 1, y: 1 }, 4))).toBe(h)
    expect(exec(h, calibrateUnderlay(f, { x: 0, y: 0 }, { x: 1, y: 0 }, 0))).toBe(h)
  })

  it('ändert Deckkraft und Sichtbarkeit und entfernt die Vorlage', () => {
    const { h: h0, f } = withUnderlay()
    let h = exec(h0, updateUnderlay(f, { opacity: 0.8, visible: false }))
    expect(h.present.floors[0].underlay).toMatchObject({ opacity: 0.8, visible: false })
    h = exec(h, setUnderlay(f, undefined))
    expect(h.present.floors[0].underlay).toBeUndefined()
  })
})

describe('Migration', () => {
  it('hebt Häuser aus Schema 1 auf die aktuelle Version', () => {
    const old = { ...createHome('Alt'), schemaVersion: 1 }
    expect(migrateHome(old).schemaVersion).toBe(SCHEMA_VERSION)
  })

  it('lehnt Daten aus einer neueren Version ab', () => {
    expect(() => migrateHome({ ...createHome('Neu'), schemaVersion: SCHEMA_VERSION + 1 })).toThrow(/neueren/)
  })
})
