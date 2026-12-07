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
2. 3D-Raumplaner: 3D-Ansicht im Ton-Modell-Stil (Three.js / React Three Fiber) mit Wechsel 2D/3D, Haus-, Etagen- und Raumansicht, Räume folgen den Wänden, Türen und Fenster, Möbel aus Bibliothek mit Maßen am Objekt, Touch-Gesten fürs iPhone
3. Räume aus Fotos einzeichnen (priorisiert):
   - Grundriss-Foto oder PDF als Vorlage hinterlegen, mit einer bekannten Strecke skalieren und nachzeichnen
   - Raumfoto vermessen: auf dem Foto die vier Bodenecken antippen und eine bekannte Länge angeben, daraus berechnet die App den Raum (Homografie der Bodenebene)
   - Fotos pro Raum speichern und in der 3D-Ansicht als Referenz zeigen
   - Möbel aus Produkt-Screenshot (Texterkennung der Maße), Passt-Prüfung
4. Smart Home: `DeviceProvider` mit Home-Assistant-Adapter (WebSocket-API, OAuth), Schalter im 3D-Plan
5. Mehrbenutzer: Supabase (Auth, Postgres mit RLS), Sync, Einladungen, Rollen Eigentümer/Mitglied
6. Veröffentlichung: PWA, Hosting, später native iPhone-App
