# 0001 Web-App zuerst

- Status: angenommen, 7. Dezember 2026
- Kontext: Laufende Kosten 0 €, kein Apple-Developer-Konto, iPhone 17 ohne LiDAR (kein RoomPlan-Scan). Gewünscht ist auch ein Web-Zugang zum Bedienen.
- Entscheidung: Erst eine Web-App mit TypeScript, React und Vite, die auf Mac, iPad und iPhone im Browser läuft. Hosting kostenlos (Cloudflare Pages oder Vercel), Backend später Supabase Free.
- Folgen: Kein Scannen per RoomPlan. Räume entstehen durch Zeichnen, Fotos und vorhandene Grundrisse. Eine native iPhone-App fürs Scannen kann später dasselbe Datenmodell und Backend nutzen.
