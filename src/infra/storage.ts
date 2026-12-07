import Dexie, { type Table } from 'dexie'
import { migrateHome } from '../core/migrate'
import { Home, newId } from '../core/model'

/**
 * Lokale Speicherung im Browser (IndexedDB über Dexie).
 * Ein Datensatz pro Haus. Jeder Datensatz wird beim Lesen und Schreiben geprüft,
 * damit beschädigte Daten nie stillschweigend in die App gelangen.
 */
export interface HomeSummary {
  id: string
  name: string
  updatedAt: string
}

class RaumplanerDb extends Dexie {
  homes!: Table<Home, string>
  assets!: Table<{ id: string; blob: Blob }, string>
  constructor(name: string) {
    super(name)
    this.version(1).stores({ homes: 'id, updatedAt' })
    // Version 2: Bilder (z. B. Grundriss-Fotos) getrennt von den Hausdaten
    this.version(2).stores({ homes: 'id, updatedAt', assets: 'id' })
  }
}

export interface HomeRepository {
  list(): Promise<HomeSummary[]>
  get(id: string): Promise<Home | undefined>
  save(home: Home): Promise<void>
  remove(id: string): Promise<void>
  /** Bild speichern, liefert die ID */
  putAsset(blob: Blob): Promise<string>
  getAsset(id: string): Promise<Blob | undefined>
}

export function createLocalRepository(dbName = 'raumplaner'): HomeRepository {
  const db = new RaumplanerDb(dbName)
  return {
    async list() {
      const all = await db.homes.orderBy('updatedAt').reverse().toArray()
      return all.map((h) => ({ id: h.id, name: h.name, updatedAt: h.updatedAt }))
    },
    async get(id) {
      const raw = await db.homes.get(id)
      if (!raw) return undefined
      return migrateHome(raw)
    },
    async save(home) {
      const valid = Home.parse(home)
      await db.transaction('rw', db.homes, async () => {
        const existing = await db.homes.get(valid.id)
        // Ältere Stände überschreiben nie neuere (z. B. zweiter Tab)
        if (existing && existing.revision > valid.revision) return
        await db.homes.put(valid)
      })
    },
    async remove(id) {
      await db.homes.delete(id)
    },
    async putAsset(blob) {
      const id = newId()
      await db.assets.put({ id, blob })
      return id
    },
    async getAsset(id) {
      return (await db.assets.get(id))?.blob
    },
  }
}

/** Export als JSON-Datei-Inhalt, Grundlage für Sicherung und Umzug. */
export const exportHome = (home: Home): string => JSON.stringify(home, null, 2)

export function importHome(json: string): Home {
  return migrateHome(JSON.parse(json))
}

/**
 * Speicher nur im Arbeitsspeicher, falls der Browser IndexedDB verweigert
 * (z. B. privater Modus oder eingebettete Vorschau). Daten gehen beim Neuladen verloren.
 */
export function createMemoryRepository(): HomeRepository {
  const homes = new Map<string, Home>()
  const assets = new Map<string, Blob>()
  return {
    async list() {
      return [...homes.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((h) => ({ id: h.id, name: h.name, updatedAt: h.updatedAt }))
    },
    async get(id) {
      return homes.get(id)
    },
    async save(home) {
      const valid = Home.parse(home)
      const existing = homes.get(valid.id)
      if (existing && existing.revision > valid.revision) return
      homes.set(valid.id, valid)
    },
    async remove(id) {
      homes.delete(id)
    },
    async putAsset(blob) {
      const id = newId()
      assets.set(id, blob)
      return id
    },
    async getAsset(id) {
      return assets.get(id)
    },
  }
}
