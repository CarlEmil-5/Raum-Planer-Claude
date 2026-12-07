# Architektur

## Schichten

```
features/  (plan-editor, später: view-3d, devices, account)
   │  nutzen
app/       (Shell, Store, Inspector)
   │  nutzen
core/      (Datenmodell, Geometrie, Befehle, Verlauf)  ← reine Funktionen, getestet
   ▲
infra/     (Speicherung lokal, später Supabase-Sync, Home-Assistant-Adapter)
```

## Datenfluss

1. Die Oberfläche erzeugt einen `Command` (z. B. `addWall`).
2. Der Store führt ihn mit `exec` aus: neuer unveränderlicher Zustand, Revision +1, Eintrag im Verlauf.
3. Der Store speichert den Stand verzögert (400 ms) über das `HomeRepository` in IndexedDB.
4. Beim Start lädt der Store das zuletzt geöffnete Haus.

## Datenmodell

`Home` → `Floor[]` → `walls`, `openings`, `rooms`, `furniture`, `fixtures`. Elemente verweisen über IDs (z. B. Öffnung → Wand, Element → `DeviceLink`). Schema und Typen kommen aus einer Quelle (Zod in `src/core/model.ts`).

## Roadmap

1. Fundament: Datenmodell, lokale Speicherung, 2D-Editor (dieser Stand)
2. 3D-Ansicht im Ton-Modell-Stil (Three.js / React Three Fiber), Möbel aus Bibliothek, Maße am Objekt, Passt-Prüfung, Fotos als Vorlage
3. Erfassung erweitern: Grundriss-Bild nachzeichnen, Möbel aus Produkt-Screenshot, Türen und Fenster
4. Smart Home: `DeviceProvider` mit Home-Assistant-Adapter (WebSocket-API, OAuth), Schalter im Plan
5. Mehrbenutzer: Supabase (Auth, Postgres mit RLS), Sync, Einladungen, Rollen Eigentümer/Mitglied
6. Veröffentlichung: PWA, Hosting, später native iPhone-App
