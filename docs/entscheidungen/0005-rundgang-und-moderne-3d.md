# 0005: Rundgang in Ich-Perspektive und moderne 3D-Darstellung

Status: angenommen (Dezember 2026), ergänzt 0004

## Kontext

Die 3D-Ansicht soll sich anfühlen, als stünde man selbst im Raum: auf Augenhöhe umschauen, durch Türen gehen, aus einer Übersicht jeden Raum direkt betreten. Dazu soll die Grafik deutlich hochwertiger sein als das reine Ton-Modell, ohne Downloads und flüssig auf dem iPhone.

## Entscheidung

- Zwei Darstellungen, umschaltbar und gespeichert: „Modern“ (Holz- und Fliesenböden, Glas, Decke mit Leuchten, Himmel, weiche Schatten, Umgebungsverdeckung) und „Modell“ (bisheriger Ton-Stil).
- Übersicht: ganze Etage als Puppenhaus, Räume über Beschriftungen in der Szene oder Chips am unteren Rand betreten.
- Rundgang: Augenhöhe 1,62 m, Umschauen durch Ziehen wie bei Panoramafotos, Laufen mit W A S D/Pfeilen, Joystick auf Touch-Geräten, Tippen auf den Boden läuft dorthin. Mini-Karte mit Blickkegel, Räume darin antippbar.
- Startpunkt: in der Tür des Raums, ein Stück zur Raummitte, Blick zur Mitte. Ohne Tür eine Ecke mit Blick in den Raum.
- Kollision als reine Logik in `core/walk.ts` (Kreis gegen Wandstrecken, Türen und Durchgänge frei), unit-getestet.
- Nachbearbeitung mit `@react-three/postprocessing`: N8AO (Umgebungsverdeckung), leichter Bloom für Leuchten, Tonwertabbildung „Neutral“ (Weiß bleibt weiß). Auf Touch-Geräten AO in halber Auflösung.
- Lichtumgebung für Spiegelungen wird lokal aus Lichtflächen erzeugt, Texturen werden im Browser gezeichnet. Keine Dateien aus dem Netz.
- Raumbeschriftungen sind normale DOM-Knöpfe, die pro Bild an ihre Bildschirmposition geschoben werden (drei/Html wirft mit React 19 beim Aushängen Fehler).
- Im Rundgang sind die Werkzeug-Tastenkürzel aus, damit W A S D nicht den Plan öffnen.

## Verworfen

- Pointer-Lock (Maus fangen): fremd für Gelegenheitsnutzer und auf dem iPad nicht verfügbar.
- Fertige HDR-Umgebungen und Foto-Texturen aus dem Netz: Downloads, Lizenzfragen, offline nicht nutzbar.
- Möbel als Hindernisse: man soll frei zwischen Möbeln umhergehen können; die Passt-Prüfung kommt als eigener Schritt.
