# Architektur

## Schichten

```
features/  (plan-editor, view-3d, library, später: photos, devices, account)
   │  nutzen
app/       (Shell, Store, Inspector)
   │  nutzen
core/      (Datenmodell, Geometrie, Befehle, Verlauf)  ← reine Funktionen, getestet
   ▲
infra/     (Speicherung lokal und verschlüsselt, Konten, später Server-Sync, Home-Assistant-Adapter)
```

## Datenfluss

1. Die Oberfläche erzeugt einen `Command` (z. B. `addWall`).
2. Der Store führt ihn mit `exec` aus: neuer unveränderlicher Zustand, Revision +1, Eintrag im Verlauf.
3. Der Store speichert den Stand verzögert (400 ms) über das `HomeRepository` in IndexedDB.
4. Beim Start lädt der Store das zuletzt geöffnete Haus.

## Datenmodell

`Home` → `Floor[]` → `walls`, `openings`, `rooms`, `furniture`, `fixtures`. Elemente verweisen über IDs (z. B. Öffnung → Wand, Element → `DeviceLink`). Schema und Typen kommen aus einer Quelle (Zod in `src/core/model.ts`).

## 2D und 3D aus einer Quelle

- Möbel bestehen aus einfachen Körpern (`furnitureParts` in `src/core/catalog.ts`). Daraus entstehen das Symbol im Plan (Draufsicht), das Vorschaubild in der Bibliothek und das 3D-Modell. So passen alle drei immer zusammen.
- Passt-Prüfung (`src/core/fit.ts`): rein rechnerisch aus der Etage abgeleitet, nichts davon wird gespeichert. Rechtecke werden mit dem Trennachsen-Test verglichen, die Erreichbarkeit über ein 10-cm-Raster mit Flutfüllung ab der Haustür. Das Ergebnis wird je Etagen-Objekt zwischengespeichert, weil Etagen unveränderlich sind.
- Rundgang (`src/core/walk.ts`): Kollision als Kreis gegen Wandstrecken, siehe ADR 0005. Hauspanels haben einen Standplatz (`panelSpots`); steht man davor (`panelInReach`), öffnet ein Hinweis-Button dieselbe Hauszentrale wie der feste Button. In der Mini-Karte führt ein Tipp aufs Panel dorthin.
- Flackern vermeiden (Z-Fighting): Möbelteile dürfen keine deckungsgleichen, gleich ausgerichteten Flächen haben. `separateCoplanar` rückt solche Flächen um 2 mm auseinander, ein Test prüft alle Möbel der Bibliothek (`src/core/zfight.ts`). Die Kamera nutzt einen engen Tiefenbereich (near 10 cm).
- Schalter (`src/core/fixtures.ts`, `src/core/devices.ts`): Lage, Raum und Fenster gehören zum Plan und laufen als Befehle; der Gerätezustand (an, Helligkeit, Rollladenstellung) gehört dem Gerät und läuft über einen `DeviceProvider` (`src/infra/devices`), siehe ADR 0006.
- Wände mit Türen und Fenstern zerlegt `wallPieces` in massive Quader (Wandstücke, Brüstung, Sturz). Das ist einfacher und robuster als boolesche Operationen und läuft flüssig auf dem iPhone.
- Eckpunkte verschiebt `moveVertexInFloor`: Wandenden und Raumecken am selben Punkt wandern gemeinsam, Öffnungen bleiben in ihrer Wand.
- Die 3D-Ansicht wird erst beim Umschalten geladen (eigenes Bundle), der Start bleibt schnell. Ihre Auflösung passt sich über `PerformanceMonitor` der Leistung an.
- Konten (`src/infra/auth`, `src/app/session.ts`, `src/features/account`): `Root` zeigt erst Anmeldung oder Nutzung ohne Konto, dann die App mit dem Speicher des Kontos. Details und DSGVO-Maßnahmen in ADR 0007.

## Roadmap

1. Fundament: Datenmodell, lokale Speicherung, 2D-Editor (fertig)
2. 3D-Raumplaner (dieser Stand): 3D-Ansicht im Ton-Modell-Stil (Three.js / React Three Fiber) mit Wechsel 2D/3D, Haus-, Etagen- und Raumansicht, Räume folgen den Wänden, Türen und Fenster, Möbel aus Bibliothek mit Maßen am Objekt, Touch-Gesten fürs iPhone
3. Räume aus Fotos einzeichnen (priorisiert):
   - Grundriss-Foto oder PDF als Vorlage hinterlegen, mit einer bekannten Strecke skalieren und nachzeichnen
   - Raumfoto vermessen: auf dem Foto die vier Bodenecken antippen und eine bekannte Länge angeben, daraus berechnet die App den Raum (Homografie der Bodenebene)
   - Fotos pro Raum speichern und in der 3D-Ansicht als Referenz zeigen
   - Möbel aus Produkt-Screenshot (Texterkennung der Maße), Passt-Prüfung
4. Smart Home: `DeviceProvider` mit Home-Assistant-Adapter (WebSocket-API, OAuth), Schalter im 3D-Plan
5. Mehrbenutzer: Supabase (Auth, Postgres mit RLS), Sync, Einladungen, Rollen Eigentümer/Mitglied
6. Veröffentlichung: PWA, Hosting, später native iPhone-App
