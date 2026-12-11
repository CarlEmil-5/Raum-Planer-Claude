import { describe, expect, it } from 'vitest'
import { createHome } from '../core/model'
import { createMemoryRepository } from './storage'
import { assetIdsOf, exportableHomes, moveAll } from './transfer'

describe('Häuser übertragen', () => {
  it('verschiebt Häuser samt Bildern und passt Verweise an', async () => {
    const from = createMemoryRepository()
    const to = createMemoryRepository()
    const home = createHome('Gast')
    const assetId = await from.putAsset(new Blob(['bild'], { type: 'image/png' }))
    home.floors[0].underlay = { assetId, origin: { x: 0, y: 0 }, metersPerPx: 0.01, width: 100, height: 100, opacity: 0.6, visible: true }
    await from.save(home)
    expect(assetIdsOf(home)).toEqual([assetId])

    expect(await moveAll(from, to)).toBe(1)
    expect(await from.list()).toHaveLength(0)
    const moved = await to.get(home.id)
    const newAsset = assetIdsOf(moved!)[0]
    expect(newAsset).toBeDefined()
    expect(await (await to.getAsset(newAsset))!.text()).toBe('bild')

    const out = await exportableHomes(to)
    expect(out.homes).toHaveLength(1)
    expect(out.images[newAsset]).toMatch(/^data:image\/png;base64,/)
  })
})
