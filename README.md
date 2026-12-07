# Raumplaner

Web-App zum Erfassen von Grundrissen im Maßstab 1:1, zum Einplanen von Möbeln und zum Steuern von Smart-Home-Geräten direkt im Plan. Läuft im Browser auf Mac, iPad und iPhone.

## Stand

Phase 1 (Fundament):

- Häuser und Etagen anlegen, lokal im Browser gespeichert (IndexedDB)
- 2D-Editor: Wände zeichnen mit Raster (5 cm), Punkt- und 45°-Fang, Räume als Umriss anlegen
- Maße an jeder Wand, Fläche pro Raum
- Wandlänge exakt in cm eintragen (Nachmessen), angeschlossene Wände wandern mit
- Rückgängig/Wiederholen, Löschen, Tastenkürzel

Phase 2 (3D-Raumplaner):

- 3D-Ansicht im Ton-Modell-Stil, umschaltbar Plan/3D, Ausschnitt Haus, Etage oder Raum, „Wände niedrig“ zum Hineinschauen
- Türen, Fenster und Durchgänge in Wänden, im Plan entlang der Wand verschiebbar, Maße im Inspector
- Möbelbibliothek mit 36 Vorlagen in echten Maßen, Suche und Kategorien; Möbel ziehen, drehen, Maße ändern, duplizieren, Notiz
- Ecken von Wänden und Räumen ziehen, Räume folgen den Wänden
- iPhone und iPad: Zwei-Finger-Zoom, Tippen statt Klicken, Werkzeugleiste unten
- Beispielwohnung zum Ausprobieren

Phase 3, Schritt 1 (Grundriss-Foto):

- Foto oder Screenshot eines Grundrisses pro Etage hinterlegen (wird verkleinert und getrennt gespeichert)
- Maßstab über zwei Punkte und eine bekannte Länge setzen, Bild verschieben, Deckkraft, ein-/ausblenden
- Darauf Wände und Räume nachzeichnen

Phase 3, Schritt 2 (Raumfoto):

- Raum aus einem normalen Foto vermessen: vier Bodenecken antippen, eine Kante eingeben; die zweite wird aus der Perspektive geschätzt (oder exakt eingegeben)
- Raum mit vier Wänden wird neben den Grundriss gelegt

## Bedienung

| Aktion | Mac |
| --- | --- |
| Auswählen / Wand / Raum / Tür / Fenster / Möbel | V / W / R / T / F / M |
| Möbel verschieben | ziehen, Pfeiltasten (1 cm), Umschalt + Pfeil (10 cm) |
| Ecke verschieben | Wand oder Raum wählen, runden Griff ziehen |
| Wandkette beenden | Doppelklick oder Esc |
| Raum schließen | ersten Punkt anklicken, Enter oder Doppelklick |
| 45°-Fang aufheben | Alt gedrückt halten |
| Plan verschieben | Zwei-Finger-Wischen, Ziehen auf freier Fläche, Leertaste + Ziehen |
| Zoomen | Pinch, Cmd + Scrollen, Knöpfe unten rechts |
| 3D drehen / zoomen | ziehen / Pinch oder Scrollen, Rechtsklick verschiebt |
| Rückgängig / Wiederholen | Cmd+Z / Cmd+Shift+Z |
| Löschen | Entf oder Backspace |

## Entwicklung

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Unit-Tests (Vitest)
npm run typecheck  # TypeScript
npm run lint       # oxlint
npm run build      # Produktions-Build nach dist/
```

Weitere Infos: [Architektur](docs/architektur.md), [Entscheidungen](docs/entscheidungen/), [CLAUDE.md](CLAUDE.md).
