# 0007 Lokale Benutzerkonten und Datenschutz

## Kontext

Die App soll sich wie ein echter Dienst mit Registrierung und Anmeldung anfühlen, vorerst aber vollständig lokal laufen. Personenbezogene Daten müssen nach DSGVO geschützt sein (Datenminimierung, Sicherheit, Einwilligung, Auskunft, Löschung). Später soll ein Server angebunden werden können.

## Entscheidung

- **Schnittstelle `AuthProvider`** (`src/infra/auth/types.ts`). Heute erfüllt sie `createLocalAuth` (IndexedDB), später ein Server-Anbieter (z. B. Supabase in der EU). Die Oberfläche kennt nur die Schnittstelle und den Store `src/app/session.ts`.
- **Passwörter** werden nie gespeichert. PBKDF2-SHA-256 mit 600 000 Durchläufen (OWASP 2023) und 16 Byte Salz liefert 64 Byte: 32 Byte Prüfwert (Vergleich in konstanter Zeit), 32 Byte Schlüssel zum Einpacken (AES-KW) des Datenschlüssels. Passwortregeln nach BSI/NIST: mindestens 10 Zeichen, höchstens 72 Byte (bcrypt-Grenze für einen späteren Server), bekannte und triviale Passwörter abgelehnt, kein Sonderzeichenzwang.
- **Verschlüsselung**: Jedes Konto hat einen zufälligen AES-GCM-256-Datenschlüssel. E-Mail und Name liegen verschlüsselt vor, die E-Mail zum Wiederfinden nur als SHA-256-Hash. Häuser und Bilder eines Kontos liegen in einem eigenen Speicher `raumplaner-u-<id>` und sind mit `createSecureRepository` verschlüsselt. Klartext bleiben nur ID, Revision und Änderungszeit.
- **Sitzung**: Nach dem Auspacken ist der Datenschlüssel nicht exportierbar. „Angemeldet bleiben“ legt nur diesen nicht auslesbaren `CryptoKey` in IndexedDB ab, höchstens 30 Tage; ohne die Option lebt er nur im Arbeitsspeicher.
- **Schutz vor Ausprobieren**: ab 5 Fehlversuchen Sperre von 30 s, verdoppelt bis höchstens 15 min. Gleiche Meldung und gleiche Rechenzeit bei unbekannter E-Mail und falschem Passwort.
- **Ohne Konto** bleibt der bisherige, unverschlüsselte Speicher `raumplaner`, damit vorhandene Pläne erhalten bleiben. Bei der Registrierung können sie ins Konto verschoben werden.
- **Betroffenenrechte** im Konto-Blatt: Datenexport als JSON mit eingebetteten Bildern (Art. 15, 20), Name ändern (Art. 16), Konto samt Daten löschen (Art. 17). Einwilligung wird mit Version und Zeitpunkt gespeichert; ändert sich `PRIVACY_VERSION`, wird neu gefragt.
- **Passwort vergessen**: Lokal ist keine Wiederherstellung möglich (sonst wäre die Verschlüsselung wertlos). Das Konto kann nach Bestätigung samt Daten entfernt werden.

## Folgen

- Kein Server, keine Weitergabe, kein Tracking. Der Datenschutzhinweis (`src/features/account/PrivacyNotice.tsx`) beschreibt genau diesen Stand und braucht vor einer Veröffentlichung noch Name und Anschrift des Verantwortlichen.
- Mit Server-Anbindung: neuer `AuthProvider`, Datenschutzhinweis anpassen (Auftragsverarbeitung, Hosting in der EU), `PRIVACY_VERSION` erhöhen, Rücksetzen per Mail statt Löschen.
- Grenzen: Wer Zugriff auf das entsperrte Gerät und eine aktive Sitzung hat, kann die Daten lesen. Gegen Schadcode im Browser hilft der nicht exportierbare Schlüssel nur begrenzt.
