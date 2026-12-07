# 0002 Ein Dokument pro Haus, lokal zuerst

- Status: angenommen, 7. Dezember 2026
- Kontext: Phase 1 braucht schnelle, verlässliche lokale Speicherung. Sync und Mehrbenutzer kommen in Phase 5.
- Entscheidung: Jedes Haus ist ein validiertes Dokument (Zod) in IndexedDB. Jede Änderung erhöht `revision`. Ältere Revisionen überschreiben nie neuere.
- Folgen: Einfach und robust für einen Nutzer. Für den Sync in Phase 5 wird das Dokument auf Tabellen pro Element abgebildet (Supabase mit Row Level Security). IDs sind bereits UUIDs, damit das ohne Umbau geht.
