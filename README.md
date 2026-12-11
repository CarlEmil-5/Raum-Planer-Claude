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

- 3D-Ansicht im Ton-Modell-Stil, umschaltbar Plan/3D, Ausschnitt Haus oder Etage, „Wände niedrig“ zum Hineinschauen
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

Phase 3, Schritt 3 (Rundgang in 3D):

- Übersicht der Etage, jeden Raum per Beschriftung oder Chip betreten
- Ich-Perspektive auf Augenhöhe: umschauen durch Ziehen, laufen mit W A S D, Joystick auf iPhone und iPad, Boden antippen läuft dorthin, Wände halten auf, Türen sind offen
- Mini-Karte mit Standort und Blickrichtung, Räume darin antippen
- Darstellung „Modern“ (Holz- und Fliesenböden, Glas, Deckenleuchten, Himmel, weiche Schatten, Umgebungsverdeckung) oder „Modell“ (Ton)
- Beispielwohnung mit Vorhängen, Bildern, Lampen, Bücherregal, Pflanzen und TV-Wand

Phase 3, Schritt 4 (Passt-Prüfung):

- Prüft live beim Einrichten: Möbel überschneiden sich, ragen in Wände, Türen gehen nicht ganz auf, Durchgänge zugestellt
- Platzbedarf nach Richtwerten (angelehnt an DIN 18011): 70 cm vor Schränken und Küchenzeilen, 50 cm neben dem Bett, 60 cm breite Wege
- Erreichbarkeit: ein Raster prüft von der Haustür aus, ob jedes Möbel und jeder Raum zu Fuß erreichbar ist
- Im Plan rot (Fehler) oder orange (Hinweis) markiert, Liste im Inspector, Antippen springt zum Möbel

Phase 3, Schritt 5 (Messen und Export):

- Messwerkzeug (L): Strecken antippen, Längen je Abschnitt und gesamt; fängt an Wandoberflächen, Ecken und Möbelkanten (lichte Maße), Alt misst frei
- Export je Etage als druckfertiger Plan auf A4 quer mit rundem Maßstab (1:50, 1:75 …), Maßstabsbalken, Raumnamen, Flächen und Außenmaßen
- Drucken oder als PDF sichern, Bild (PNG, doppelte Auflösung) oder Vektor (SVG); auf iPhone und iPad über das Teilen-Menü

Phase 3, Schritt 6 (Licht- und Rollladenschalter):

- Werkzeug „Schalter“ (S): auf eine Wand tippen setzt einen Licht- oder Rollladenschalter auf der Raumseite (105 cm hoch); Raum und Fenster werden automatisch zugeordnet
- Antippen öffnet die kleine Steueranzeige: Licht an/aus, dimmen (Regler und 25/50/75/100 %), Rollladen hoch/stopp/runter und Position
- Verwalten im selben Feld: Name, Art, Raum, gesteuerte Fenster, dimmbar, Montagehöhe, Gerät; im Plan entlang der Wand ziehen
- Übersicht aller Schalter der Etage mit schnellem Schalten
- 3D: Schalter an der Wand (antippen wählt aus, nochmal antippen schaltet), Deckenlicht folgt dem Schalter, Rollläden fahren sichtbar vor den Fenstern
- Steuerung läuft über einen Geräte-Adapter (`DeviceProvider`); jetzt ein Demo-Adapter im Browser, Home Assistant folgt in Phase 4

Phase 3, Schritt 7 (Licht sichtbar, Fernseher, Startgrafik):

- Licht blendet in 3D weich auf, warmer Lichtschein auf dem Boden; Räume mit Licht an sind im Plan warm eingefärbt und in 3D mit Lampenpunkt markiert
- Rollläden gleiten in 3D, im Plan zeigt ein Balken vor dem Fenster, wie weit sie zu sind
- Fernseher (Smart-TV) per App ein- und ausschalten: Anzeige im Inspector, Liste der Etage, Bild in 3D (zweimal antippen schaltet)
- Beispielwohnung startet lebendig: Licht in Wohnzimmer und Küche an, Rollläden im Schlaf- und Arbeitszimmer teils zu
- Neue, detailreichere Startgrafik mit kleiner Einschalt-Animation

## Bedienung

| Aktion | Mac |
| --- | --- |
| Auswählen / Wand / Raum / Tür / Fenster / Schalter / Möbel / Messen | V / W / R / T / F / S / M / L |
| Möbel verschieben | ziehen, Pfeiltasten (1 cm), Umschalt + Pfeil (10 cm) |
| Ecke verschieben | Wand oder Raum wählen, runden Griff ziehen |
| Wandkette beenden | Doppelklick oder Esc |
| Raum schließen | ersten Punkt anklicken, Enter oder Doppelklick |
| 45°-Fang aufheben | Alt gedrückt halten |
| Plan verschieben | Zwei-Finger-Wischen, Ziehen auf freier Fläche, Leertaste + Ziehen |
| Zoomen | Pinch, Cmd + Scrollen, Knöpfe unten rechts |
| 3D drehen / zoomen | ziehen / Pinch oder Scrollen, Rechtsklick verschiebt |
| Raum betreten | Beschriftung oder Chip antippen, im Rundgang Raum in der Mini-Karte |
| Rundgang: umschauen / laufen | ziehen / W A S D oder Pfeile, Q E drehen, Umschalt schneller, Boden anklicken |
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
