# CLAUDE.md

Hinweise für die Arbeit an diesem Repository.

## Projekt

Smart-Home-Raumplaner als Web-App (TypeScript, React, Vite). Zielgeräte: MacBook, iPad, iPhone im Browser. Sprache der Oberfläche und der Kommentare: Deutsch.

## Befehle

- `npm run dev`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
- Vor jedem Commit: Tests, Typecheck und Lint müssen grün sein.

## Struktur

- `src/core/` reine Logik ohne React und ohne Browser-APIs: Datenmodell (`model.ts`, Zod-Schemas), Geometrie, Befehle, Verlauf. Alles hier ist unit-getestet.
- `src/infra/` Anbindung an die Außenwelt: lokale Speicherung (Dexie/IndexedDB), verschlüsselter Speicher je Konto, lokale Konten (`infra/auth`). Später Server-Sync und Smart-Home-Adapter.
- `src/features/<name>/` je Funktion ein Modul (z. B. `plan-editor`). Features kennen `core` und den Store, nicht einander.
- `src/app/` Shell, globaler Store (Zustand), Inspector.
- `docs/` Architektur und Entscheidungen (ADR, eine Datei pro Entscheidung).

## Regeln

- Längen immer in Metern speichern, nur in der Anzeige in cm umrechnen.
- Jede Änderung am Haus läuft als `Command` über `exec` (Rückgängig, Revision, späterer Sync). Nie den Zustand direkt verändern.
- Neue Felder im Datenmodell: Schema in `model.ts` erweitern, `SCHEMA_VERSION` erhöhen und eine Migration ergänzen.
- Smart-Home-Zugriff nur über einen `DeviceProvider`-Adapter (kommt in Phase 4), nie direkt aus UI-Komponenten.
- Keine Geheimnisse (Tokens, Schlüssel) im Code oder im Repository.
- Konten nur über die Schnittstelle `AuthProvider`. Personenbezogene Daten nur verschlüsselt speichern; neue Datenarten im Datenschutzhinweis ergänzen und `PRIVACY_VERSION` erhöhen (ADR 0007).
