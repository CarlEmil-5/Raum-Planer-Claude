# 0003 Home Assistant als Geräte-Zentrale

- Status: angenommen, 7. Dezember 2026
- Kontext: Geräte verschiedener Hersteller (Govee, Popotan/Tuya, Amazon-Steckdosen), Alexa soll weiter funktionieren, die App darf keinen Zugriff auf das Amazon-Konto bekommen.
- Entscheidung: Die App spricht nur mit Home Assistant (WebSocket-API, OAuth mit PKCE). Home Assistant bindet die Hersteller ein: Govee über "Govee lights local", Popotan über die Tuya-Integration. Amazon-Steckdosen schrittweise durch Matter-Steckdosen ersetzen.
- Folgen: Eine einzige Schnittstelle in der App, egal wie viele Hersteller. Home-Assistant-Hardware wird erst in Phase 4 gebraucht. Fernzugriff ohne Abo über Tailscale.

## Umsetzung (17. Dezember 2026)

- Bibliothek `home-assistant-js-websocket`: Anmeldung über OAuth (Weiterleitung zu Home Assistant, PKCE), danach WebSocket mit `subscribeEntities` und `callService`.
- Adapter `infra/devices/homeAssistant.ts`, Übersetzung der Zustände und Befehle in `infra/devices/haMapping.ts` (getestet).
- Zugangsschlüssel liegen nur verschlüsselt mit dem Kontoschlüssel im Browser (`raumplaner.ha.<Speicher>`), daher nur mit Konto. Konto löschen entfernt sie.
- Voraussetzungen in Home Assistant: über https erreichbar (Browser verbieten https → http) und die Adresse der App in `http: cors_allowed_origins` eingetragen.
- Ein Schalter wird im Plan mit einer Entität passender Art verknüpft (Licht → `light`, Rollladen → `cover`, Heizung/Klima → `climate`, Steckdose → `switch`, Melder → `binary_sensor`).
