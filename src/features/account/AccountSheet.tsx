import { useState, type FormEvent } from 'react'
import { checkPassword } from '../../core/account'
import { useSession } from '../../app/session'
import { AuthError } from '../../infra/auth/types'
import { AIcon, Field, PasswordMeter, Sheet } from './ui'
import { downloadBlob, initials } from './util'
import './account.css'

type Panel = 'main' | 'password' | 'delete' | 'deleteGuest'

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })

/** Konto, Sicherheit und Datenschutz an einem Ort (auch für die Nutzung ohne Konto) */
export function AccountSheet() {
  const s = useSession()
  const [panel, setPanel] = useState<Panel>('main')
  const [toast, setToast] = useState<string | null>(null)
  const close = () => s.setAccountOpen(false)
  const flash = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2600)
  }

  async function exportData() {
    const { name, blob } = await s.exportData()
    downloadBlob(blob, name)
    flash('Datenexport heruntergeladen')
  }

  const session = s.session
  const title = panel === 'password' ? 'Passwort ändern' : panel === 'delete' ? 'Konto löschen' : panel === 'deleteGuest' ? 'Lokale Pläne löschen' : session ? 'Dein Konto' : 'Ohne Konto'

  return (
    <Sheet title={title} onClose={panel === 'main' ? close : () => setPanel('main')}>
      {panel === 'main' && (
        <div className="account">
          {session ? (
            <>
              <div className="account-head">
                <span className="avatar big">{initials(session.profile.name, session.account.email)}</span>
                <div>
                  <NameEditor />
                  <div className="muted">{session.account.email}</div>
                </div>
              </div>

              <h3>Sicherheit</h3>
              <div className="list">
                <button type="button" className="list-row" onClick={() => setPanel('password')}>
                  <AIcon name="key" /> <span>Passwort ändern</span> <AIcon name="chevron" size={18} />
                </button>
                <button type="button" className="list-row" onClick={() => s.signOut()}>
                  <AIcon name="logout" /> <span>Abmelden</span> <AIcon name="chevron" size={18} />
                </button>
              </div>
            </>
          ) : (
            <div className="account-cta">
              <p>Ohne Konto liegen deine Pläne unverschlüsselt im Browser. Mit einem Konto werden Pläne und Fotos verschlüsselt und getrennt von anderen Personen an diesem Gerät gespeichert.</p>
              <button type="button" className="primary" onClick={() => s.showSignIn()}>
                Konto erstellen oder anmelden
              </button>
            </div>
          )}

          <h3>Deine Daten</h3>
          <div className="list">
            <button type="button" className="list-row" onClick={exportData}>
              <AIcon name="download" /> <span>Alle Daten exportieren (JSON)</span> <AIcon name="chevron" size={18} />
            </button>
            <button type="button" className="list-row" onClick={() => s.setPrivacyOpen(true)}>
              <AIcon name="doc" /> <span>Datenschutzhinweis</span> <AIcon name="chevron" size={18} />
            </button>
            {session ? (
              <button type="button" className="list-row danger" onClick={() => setPanel('delete')}>
                <AIcon name="trash" /> <span>Konto und alle Daten löschen</span> <AIcon name="chevron" size={18} />
              </button>
            ) : (
              <button type="button" className="list-row danger" onClick={() => setPanel('deleteGuest')}>
                <AIcon name="trash" /> <span>Alle Pläne auf diesem Gerät löschen</span> <AIcon name="chevron" size={18} />
              </button>
            )}
          </div>

          <p className="account-foot">
            <AIcon name="device" size={16} />
            {session
              ? `Konto seit ${fmtDate(session.account.createdAt)}. Einwilligung vom ${session.account.consent ? fmtDate(session.account.consent.acceptedAt) : '–'}. Alle Daten liegen nur auf diesem Gerät.`
              : 'Alle Pläne liegen nur auf diesem Gerät. Es werden keine Daten an Server übertragen.'}
          </p>
        </div>
      )}
      {panel === 'password' && <ChangePassword onDone={() => (setPanel('main'), flash('Passwort geändert'))} />}
      {panel === 'delete' && <DeleteAccount />}
      {panel === 'deleteGuest' && (
        <div className="stack">
          <p>Alle Pläne und Fotos, die ohne Konto auf diesem Gerät gespeichert sind, werden endgültig gelöscht.</p>
          <button
            type="button"
            className="danger-solid"
            onClick={async () => {
              await s.deleteGuestData()
              close()
            }}
          >
            Endgültig löschen
          </button>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <AIcon name="check" size={18} /> {toast}
        </div>
      )}
    </Sheet>
  )
}

function NameEditor() {
  const s = useSession()
  const current = s.session?.profile.name ?? ''
  const [name, setName] = useState(current)
  const save = () => {
    if (name.trim() !== current) s.updateProfile({ name })
  }
  return (
    <input
      className="name-input"
      value={name}
      placeholder="Dein Name"
      aria-label="Anzeigename"
      maxLength={80}
      onChange={(e) => setName(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const s = useSession()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const email = s.session?.account.email ?? ''
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!checkPassword(next, email).ok) return setError('Bitte wähle ein stärkeres neues Passwort.')
    setBusy(true)
    setError(null)
    try {
      await s.changePassword(current, next)
      onDone()
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="stack" onSubmit={submit} noValidate>
      <input type="email" value={email} autoComplete="username" readOnly hidden />
      <Field label="Aktuelles Passwort" type="password" value={current} onChange={setCurrent} autoComplete="current-password" autoFocus />
      <Field label="Neues Passwort" type="password" value={next} onChange={setNext} autoComplete="new-password" hint={<PasswordMeter password={next} email={email} />} />
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary" disabled={busy || !current || !next}>
        {busy ? <span className="spinner" aria-label="Bitte warten" /> : 'Passwort ändern'}
      </button>
    </form>
  )
}

function DeleteAccount() {
  const s = useSession()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await s.deleteAccount(password)
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Das hat nicht geklappt.')
      setBusy(false)
    }
  }
  return (
    <form className="stack" onSubmit={submit} noValidate>
      <p>Dein Konto, alle Pläne und Fotos werden sofort und endgültig von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.</p>
      <p className="muted">Tipp: Exportiere deine Daten vorher, wenn du sie behalten möchtest.</p>
      <Field label="Passwort zur Bestätigung" type="password" value={password} onChange={setPassword} autoComplete="current-password" autoFocus />
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="danger-solid" disabled={busy || !password}>
        {busy ? <span className="spinner" aria-label="Bitte warten" /> : 'Konto endgültig löschen'}
      </button>
    </form>
  )
}
