import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { createHome } from '../core/model'
import { createSecureRepository } from './secureStorage'

const key = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])

describe('verschlüsselter Speicher', () => {
  it('speichert und liest Häuser und Bilder, ohne Klartext abzulegen', async () => {
    const repo = createSecureRepository('secure-test-1', await key())
    const home = createHome('Wohnung Musterstraße 5')
    await repo.save(home)
    const id = await repo.putAsset(new Blob(['geheimes foto'], { type: 'image/jpeg' }))
    expect((await repo.list())[0].name).toBe('Wohnung Musterstraße 5')
    expect((await repo.get(home.id))?.name).toBe('Wohnung Musterstraße 5')
    const blob = await repo.getAsset(id)
    expect(blob?.type).toBe('image/jpeg')
    expect(await blob?.text()).toBe('geheimes foto')

    const raw = new Dexie('secure-test-1')
    raw.version(1).stores({ homes: 'id, updatedAt', assets: 'id' })
    const dump = JSON.stringify(await raw.table('homes').toArray())
    expect(dump).not.toContain('Musterstraße')
    const asset = await raw.table('assets').get(id)
    expect(new TextDecoder().decode(asset.data)).not.toContain('geheimes')
    raw.close()
  })

  it('lässt sich mit einem anderen Schlüssel nicht lesen', async () => {
    const a = createSecureRepository('secure-test-2', await key())
    const home = createHome('Haus')
    await a.save(home)
    const b = createSecureRepository('secure-test-2', await key())
    await expect(b.get(home.id)).rejects.toThrow()
  })

  it('überschreibt neuere Stände nicht mit älteren', async () => {
    const repo = createSecureRepository('secure-test-3', await key())
    const home = createHome('Haus')
    await repo.save({ ...home, revision: 5, name: 'Neu' })
    await repo.save({ ...home, revision: 3, name: 'Alt' })
    expect((await repo.get(home.id))?.name).toBe('Neu')
  })
})
