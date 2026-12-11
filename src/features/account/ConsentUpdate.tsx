import { useSession } from '../../app/session'
import './account.css'

/** Erscheint, wenn sich der Datenschutzhinweis geändert hat und neu zugestimmt werden muss */
export function ConsentUpdate() {
  const s = useSession()
  return (
    <div className="sheet-backdrop">
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Datenschutzhinweis aktualisiert">
        <header className="sheet-head">
          <h2>Datenschutzhinweis aktualisiert</h2>
        </header>
        <div className="sheet-body stack">
          <p>Wir haben den Datenschutzhinweis angepasst. Bitte lies ihn kurz und stimme zu, um weiterzumachen.</p>
          <button type="button" className="ghost" onClick={() => s.setPrivacyOpen(true)}>
            Datenschutzhinweis lesen
          </button>
          <button type="button" className="primary" onClick={() => s.acceptConsent()}>
            Zustimmen und weiter
          </button>
          <button type="button" className="link center" onClick={() => s.signOut()}>
            Nicht zustimmen und abmelden
          </button>
        </div>
      </div>
    </div>
  )
}
