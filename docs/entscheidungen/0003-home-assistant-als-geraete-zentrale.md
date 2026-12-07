# 0003 Home Assistant als Geräte-Zentrale

- Status: angenommen, 7. Dezember 2026
- Kontext: Geräte verschiedener Hersteller (Govee, Popotan/Tuya, Amazon-Steckdosen), Alexa soll weiter funktionieren, die App darf keinen Zugriff auf das Amazon-Konto bekommen.
- Entscheidung: Die App spricht nur mit Home Assistant (WebSocket-API, OAuth mit PKCE). Home Assistant bindet die Hersteller ein: Govee über "Govee lights local", Popotan über die Tuya-Integration. Amazon-Steckdosen schrittweise durch Matter-Steckdosen ersetzen.
- Folgen: Eine einzige Schnittstelle in der App, egal wie viele Hersteller. Home-Assistant-Hardware wird erst in Phase 4 gebraucht. Fernzugriff ohne Abo über Tailscale.
