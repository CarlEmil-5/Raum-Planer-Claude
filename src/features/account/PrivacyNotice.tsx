import { PRIVACY_VERSION } from '../../core/account'
import { useSession } from '../../app/session'
import { Sheet } from './ui'
import './account.css'

/**
 * Datenschutzhinweis nach Art. 13 DSGVO für den heutigen Stand: Alles läuft lokal im Browser.
 * Sobald ein Server angebunden wird, muss dieser Text angepasst und PRIVACY_VERSION erhöht werden.
 */
export function PrivacyNotice() {
  const close = useSession((s) => s.setPrivacyOpen)
  return (
    <Sheet title="Datenschutzhinweis" onClose={() => close(false)} wide>
      <article className="legal">
        <p className="legal-tldr">
          <strong>Kurz gesagt:</strong> Alles, was du in der App eingibst, bleibt auf deinem Gerät. Es gibt keinen Server, keine Weitergabe, keine Werbung und kein Tracking. Du kannst deine Daten jederzeit
          exportieren oder löschen.
        </p>

        <h3>1. Verantwortlicher</h3>
        <p>
          [Name, Anschrift und E-Mail des Anbieters vor einer Veröffentlichung hier eintragen]. Solange die App ausschließlich lokal läuft, erhält der Anbieter keine deiner Daten. Gespeichert wird nur im
          Speicher deines Browsers (IndexedDB und localStorage) auf deinem Gerät.
        </p>

        <h3>2. Welche Daten verarbeitet werden</h3>
        <ul>
          <li>
            <strong>Konto:</strong> E-Mail-Adresse und freiwillig ein Anzeigename, beide verschlüsselt. Zum Wiederfinden des Kontos wird zusätzlich ein Hash der E-Mail-Adresse gespeichert.
          </li>
          <li>
            <strong>Passwort:</strong> wird nie gespeichert. Gespeichert wird nur ein daraus abgeleiteter Prüfwert (PBKDF2-SHA-256 mit 600 000 Durchläufen und zufälligem Salz).
          </li>
          <li>
            <strong>Nachweise:</strong> Zeitpunkt der Registrierung, Version und Zeitpunkt deiner Einwilligung, Anzahl fehlgeschlagener Anmeldeversuche (zum Schutz vor Ausprobieren).
          </li>
          <li>
            <strong>Pläne:</strong> Grundrisse, Räume, Möbel, Schalter, Geräte und Fotos, die du hinzufügst. Sie können Rückschlüsse auf deine Wohnung zulassen und werden im Konto verschlüsselt gespeichert.
          </li>
          <li>
            <strong>Home Assistant (nur wenn du es verbindest):</strong> Adresse deines Home Assistant und die Zugangsschlüssel aus der Anmeldung dort, verschlüsselt mit deinem Konto. Zum Steuern liest die App die Zustände deiner Geräte direkt von deinem Home Assistant. Dein Passwort für Home Assistant sieht die App nie.
          </li>
          <li>
            <strong>Energieanzeige:</strong> geschätzter Tagesverbrauch je Plan als Zahl, nur im Browser.
          </li>
          <li>
            <strong>Einstellungen:</strong> zuletzt geöffneter Plan, gewählte Ansicht und ob du ohne Konto arbeitest (ohne Personenbezug).
          </li>
        </ul>

        <h3>3. Zwecke und Rechtsgrundlagen</h3>
        <ul>
          <li>Bereitstellung der App-Funktionen und deines Kontos: Art. 6 Abs. 1 lit. b DSGVO sowie deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO.</li>
          <li>Schutz deines Kontos (Sperre nach Fehlversuchen): Art. 6 Abs. 1 lit. f DSGVO, berechtigtes Interesse an Datensicherheit.</li>
          <li>Speichern im Browser: unbedingt erforderlich für den von dir gewünschten Dienst, § 25 Abs. 2 Nr. 2 TDDDG. Es werden keine Cookies von Drittanbietern gesetzt.</li>
        </ul>

        <h3>4. Speicherdauer</h3>
        <p>
          Deine Daten bleiben gespeichert, bis du sie löschst (Konto löschen, Pläne löschen oder Browserdaten löschen). „Angemeldet bleiben“ endet automatisch nach 30 Tagen oder beim Abmelden.
        </p>

        <h3>5. Empfänger und Drittländer</h3>
        <p>Keine. Es werden keine Daten an den Anbieter oder an Dritte übertragen und keine externen Schriften, Skripte oder Analysedienste geladen. Verbindest du Home Assistant, spricht die App direkt mit deinem eigenen Home Assistant unter der Adresse, die du angibst.</p>

        <h3>6. Sicherheit</h3>
        <ul>
          <li>Persönliche Angaben, Pläne und Fotos im Konto: AES-GCM mit 256 Bit. Der Schlüssel ist mit deinem Passwort geschützt und für Skripte nicht auslesbar.</li>
          <li>Sperre nach 5 Fehlversuchen, die Wartezeit steigt mit jedem weiteren Versuch.</li>
          <li>Ohne Konto werden Pläne unverschlüsselt im Browser gespeichert.</li>
          <li>Bitte schütze dein Gerät zusätzlich mit Code und Geräteverschlüsselung.</li>
        </ul>

        <h3>7. Deine Rechte</h3>
        <ul>
          <li>Auskunft und Datenübertragbarkeit (Art. 15, 20): „Alle Daten exportieren“ im Konto liefert eine vollständige JSON-Datei.</li>
          <li>Berichtigung (Art. 16): Name und Pläne kannst du jederzeit selbst ändern.</li>
          <li>Löschung (Art. 17): „Konto und alle Daten löschen“ entfernt alles sofort und endgültig.</li>
          <li>Einschränkung und Widerspruch (Art. 18, 21) sowie Widerruf deiner Einwilligung (Art. 7 Abs. 3) mit Wirkung für die Zukunft, am einfachsten durch Löschen des Kontos.</li>
          <li>Beschwerde bei einer Datenschutz-Aufsichtsbehörde (Art. 77), zum Beispiel in deinem Bundesland.</li>
        </ul>

        <h3>8. Keine automatisierten Entscheidungen</h3>
        <p>Es findet kein Profiling und keine automatisierte Entscheidungsfindung nach Art. 22 DSGVO statt.</p>

        <p className="muted">Stand: {new Date(PRIVACY_VERSION).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </article>
    </Sheet>
  )
}
