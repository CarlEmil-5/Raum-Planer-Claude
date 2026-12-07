# Raumplaner

Web-App zum Erfassen von Grundrissen im Maßstab 1:1, zum Einplanen von Möbeln und zum Steuern von Smart-Home-Geräten direkt im Plan. Läuft im Browser auf Mac, iPad und iPhone.

## Stand

Phase 1 (Fundament):

- Häuser und Etagen anlegen, lokal im Browser gespeichert (IndexedDB)
- 2D-Editor: Wände zeichnen mit Raster (5 cm), Punkt- und 45°-Fang, Räume als Umriss anlegen
- Maße an jeder Wand, Fläche pro Raum
- Wandlänge exakt in cm eintragen (Nachmessen), angeschlossene Wände wandern mit
- Rückgängig/Wiederholen, Löschen, Tastenkürzel

## Bedienung

| Aktion | Mac |
| --- | --- |
| Auswählen / Wand / Raum | V / W / R |
| Wandkette beenden | Doppelklick oder Esc |
| Raum schließen | ersten Punkt anklicken, Enter oder Doppelklick |
| 45°-Fang aufheben | Alt gedrückt halten |
| Plan verschieben | Zwei-Finger-Wischen, Ziehen auf freier Fläche, Leertaste + Ziehen |
| Zoomen | Pinch, Cmd + Scrollen, Knöpfe unten rechts |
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
