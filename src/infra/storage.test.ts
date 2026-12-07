import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createHome } from '../core/model'
import { createLocalRepository, createMemoryRepository, exportHome, importHome } from './storage'

describe('Lokale Speicherung', () => {
  it('speichert, listet und lädt ein Haus', async () => {
    const repo = createLocalRepository('test-1')
    const home = createHome('Wohnung')
    await repo.save(home)
    expect((await repo.list()).map((h) => h.name)).toEqual(['Wohnung'])
    expect(await repo.get(home.id)).toEqual(home)
  })

  it('überschreibt keinen neueren Stand mit einem älteren', async () => {
    const repo = createLocalRepository('test-2')
    const home = createHome('A')
    await repo.save({ ...home, revision: 5, name: 'neu' })
    await repo.save({ ...home, revision: 3, name: 'alt' })
    expect((await repo.get(home.id))?.name).toBe('neu')
  })

  it('lehnt ungültige Daten ab', async () => {
    const repo = createLocalRepository('test-3')
    await expect(repo.save({ ...createHome('X'), floors: [] })).rejects.toThrow()
  })

  it('exportiert und importiert verlustfrei', () => {
    const home = createHome('Export')
    expect(importHome(exportHome(home))).toEqual(home)
  })
})

describe('Speicher im Arbeitsspeicher', () => {
  it('speichert, listet und schützt neuere Stände', async () => {
    const repo = createMemoryRepository()
    const home = createHome('Notfall')
    await repo.save({ ...home, revision: 5 })
    await repo.save({ ...home, revision: 2, name: 'alt' })
    expect((await repo.get(home.id))?.revision).toBe(5)
    expect(await repo.list()).toHaveLength(1)
    await repo.remove(home.id)
    expect(await repo.list()).toHaveLength(0)
  })
})

describe('Bilder', () => {
  it('speichert und lädt Bilder in beiden Speichern', async () => {
    for (const repo of [createLocalRepository('test-assets'), createMemoryRepository()]) {
      const id = await repo.putAsset(new Blob(['abc'], { type: 'text/plain' }))
      const blob = await repo.getAsset(id)
      expect(blob?.size).toBe(3)
      expect(await repo.getAsset('fehlt')).toBeUndefined()
    }
  })
})
