# 0006 Schalter im Plan, Zustand beim Gerät

- Status: angenommen, 10. Dezember 2026
- Kontext: Licht- und Rollladenschalter sollen im Raum sitzen und sich in einer kleinen Anzeige steuern und verwalten lassen. Später steuern sie echte Geräte (Home Assistant, ADR 0003), ohne Zugriff auf das Amazon-Konto.
- Entscheidung:
  - Was zum Plan gehört (Wand, Abstand, Wandseite, Höhe, Name, Raum, Fenster, Gerätezuordnung), ist Teil des Datenmodells (Schema 3) und ändert sich nur über Befehle mit Rückgängig.
  - Was zum Gerät gehört (an/aus, Helligkeit, Rollladenstellung), steht nicht im Plan und nicht im Verlauf. Die Oberfläche liest und schaltet nur über `DeviceProvider` (`get`, `send`, `subscribe`).
  - Erster Adapter ist ein Demo-Adapter im Browser (localStorage, Rollladen fährt in 6 s), damit alles ohne Hardware funktioniert. Weitere Adapter melden sich in `src/infra/devices` an; Zugangsdaten kommen aus der Anmeldung des Nutzers, nie aus dem Code.
  - Schalter hängen an der Wand (wallId, offset, side) statt an einem festen Punkt, damit sie beim Verschieben und Nachmessen mitwandern.
- Folgen: Schalten erzeugt keine Planänderung und keinen Sync-Verkehr für das Haus. Ein Home-Assistant-Adapter muss nur `DeviceProvider` umsetzen, Plan, 2D und 3D bleiben unverändert.
