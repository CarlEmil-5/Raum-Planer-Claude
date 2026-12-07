import { Home, SCHEMA_VERSION } from './model'

/**
 * Bringt gespeicherte Häuser älterer Schemaversionen auf den aktuellen Stand und prüft sie.
 * Jede Version bekommt einen eigenen Schritt, damit alte Daten nie verloren gehen.
 */
export function migrateHome(raw: unknown): Home {
  if (!raw || typeof raw !== 'object') throw new Error('Kein gültiges Haus')
  let data = raw as Record<string, unknown>
  const version = typeof data.schemaVersion === 'number' ? data.schemaVersion : 0
  if (version > SCHEMA_VERSION) throw new Error(`Haus stammt aus einer neueren App-Version (Schema ${version})`)
  // 1 → 2: optionale Grundriss-Vorlage pro Etage, sonst unverändert
  if (version <= 1) data = { ...data, schemaVersion: 2 }
  return Home.parse(data)
}
