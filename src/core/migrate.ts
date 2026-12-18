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
  // 2 → 3: Schalter bekommen optionale Felder für Wandlage, Raum, Fenster und Dimmbarkeit, sonst unverändert
  if (version <= 2) data = { ...data, schemaVersion: 3 }
  // 3 → 4: Möbel können ein Gerät haben (Fernseher), sonst unverändert
  if (version <= 3) data = { ...data, schemaVersion: 4 }
  // 4 → 5: Hauspanel als Schalterart, Zeitpläne an Schaltern und Geräten, Vorlagen-Kennung am Haus, sonst unverändert
  if (version <= 4) data = { ...data, schemaVersion: 5 }
  // 5 → 6: Heizkörper und Klimaanlage als neue Wandelemente, sonst unverändert
  if (version <= 5) data = { ...data, schemaVersion: 6 }
  // 6 → 7: Fensterkontakt, Rauch- und Bewegungsmelder als neue Wandelemente, sonst unverändert
  if (version <= 6) data = { ...data, schemaVersion: 7 }
  // 7 → 8: Automationen und Urlaubsmodus am Haus, sonst unverändert
  if (version <= 7) data = { ...data, schemaVersion: 8 }
  // 8 → 9: Räume mit Wandfarbe, Bodenbelag, Außenbereich, Dach und Sternenhimmel, Etagen mit Fassadenfarbe, sonst unverändert
  if (version <= 8) data = { ...data, schemaVersion: 9 }
  return Home.parse(data)
}
