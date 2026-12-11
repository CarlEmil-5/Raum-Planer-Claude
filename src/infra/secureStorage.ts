import Dexie, { type Table } from 'dexie'
import { migrateHome } from '../core/migrate'
import { Home, newId } from '../core/model'
import { fromB64, open, randomBytes, seal, toB64, type Sealed } from './auth/crypto'
import type { HomeRepository } from './storage'

/**
 * Verschlüsselter Speicher für die Häuser eines Kontos (gleiche Schnittstelle wie `createLocalRepository`).
 * Hausdaten, Namen und Bilder liegen nur mit AES-GCM 256 verschlüsselt in IndexedDB.
 * Unverschlüsselt bleiben nur ID, Revision und Änderungszeit, die für Sortierung und Konfliktschutz nötig sind.
 */
interface SecureHome {
  id: string
  updatedAt: string
  revision: number
  summary: Sealed
  body: Sealed
}
interface SecureAsset {
  id: string
  iv: string
  type: string
  data: ArrayBuffer
}

class SecureDb extends Dexie {
  homes!: Table<SecureHome, string>
  assets!: Table<SecureAsset, string>
  constructor(name: string) {
    super(name)
    this.version(1).stores({ homes: 'id, updatedAt', assets: 'id' })
  }
}

export function createSecureRepository(dbName: string, key: CryptoKey): HomeRepository {
  const db = new SecureDb(dbName)
  return {
    async list() {
      const all = await db.homes.orderBy('updatedAt').reverse().toArray()
      return Promise.all(all.map(async (h) => ({ id: h.id, name: (await open<{ name: string }>(h.summary, key)).name, updatedAt: h.updatedAt })))
    },
    async get(id) {
      const rec = await db.homes.get(id)
      if (!rec) return undefined
      return migrateHome(await open(rec.body, key))
    },
    async save(home) {
      const valid = Home.parse(home)
      const rec: SecureHome = {
        id: valid.id,
        updatedAt: valid.updatedAt,
        revision: valid.revision,
        summary: await seal({ name: valid.name }, key),
        body: await seal(valid, key),
      }
      await db.transaction('rw', db.homes, async () => {
        const existing = await db.homes.get(valid.id)
        // Ältere Stände überschreiben nie neuere (z. B. zweiter Tab)
        if (existing && existing.revision > valid.revision) return
        await db.homes.put(rec)
      })
    },
    async remove(id) {
      await db.homes.delete(id)
    },
    async putAsset(blob) {
      const id = newId()
      const iv = randomBytes(12)
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await blob.arrayBuffer())
      await db.assets.put({ id, iv: toB64(iv), type: blob.type, data })
      return id
    },
    async getAsset(id) {
      const rec = await db.assets.get(id)
      if (!rec) return undefined
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(rec.iv) }, key, rec.data)
      return new Blob([plain], { type: rec.type })
    },
  }
}
