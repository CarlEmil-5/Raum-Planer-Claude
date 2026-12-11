import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { checkPassword, isEmail } from '../../core/account'
import { useSession } from '../../app/session'
import { useStore } from '../../app/store'
import { AuthError } from '../../infra/auth/types'
import { AIcon, Field, PasswordMeter, Sheet } from './ui'
import './account.css'

type Mode = 'signin' | 'signup'

/** Willkommen, Anmelden und Registrieren auf einem Bildschirm, für Daumen auf dem Handy gebaut */
export function AuthScreen({ hero }: { hero: ReactNode }) {
  const s = useSession()
  const [mode, setMode] = useState<Mode>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [remember, setRemember] = useState(true)
  const [consent, setConsent] = useState(false)
  const [takeGuest, setTakeGuest] = useState(true)
  const [guestHomes, setGuestHomes] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)

  // Gibt es Pläne aus der Nutzung ohne Konto? Dann bei der Registrierung die Übernahme anbieten.
  useEffect(() => {
    useStore
      .getState()
      .repo.list()
      .then((h) => setGuestHomes(h.length))
      .catch(() => setGuestHomes(0))
  }, [])

  const emailError = tried && !isEmail(email) ? 'Bitte gib eine gültige E-Mail-Adresse ein.' : undefined
  const pwCheck = checkPassword(password, email)
  const pwError = tried && mode === 'signup' && !pwCheck.ok ? 'Bitte wähle ein stärkeres Passwort.' : tried && !password ? 'Bitte gib dein Passwort ein.' : undefined
  const consentError = tried && mode === 'signup' && !consent

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    setError(null)
    if (!isEmail(email) || !password) return
    if (mode === 'signup' && (!pwCheck.ok || !consent)) return
    setBusy(true)
    try {
      if (mode === 'signin') await s.signIn({ email, password, remember })
      else await s.signUp({ email, password, name, remember }, takeGuest && guestHomes > 0)
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Das hat nicht geklappt. Bitte versuche es erneut.')
      setBusy(false)
    }
  }

  const switchMode = (m: Mode) => {
    setMode(m)
    setTried(false)
    setError(null)
  }

  return (
    <main className="auth">
      <section className="auth-hero" aria-hidden="true">
        <div className="auth-hero-art">{hero}</div>
        <p className="auth-claim">Plane, miss und steuere dein Zuhause in 2D und 3D.</p>
      </section>

      <section className="auth-card">
        <div className="auth-brand">
          <span className="auth-logo">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M3 11l9-7 9 7M5 10v10h14V10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span>Raumplaner</span>
        </div>
        <h1>{mode === 'signup' ? 'Konto erstellen' : 'Willkommen zurück'}</h1>
        <p className="auth-sub">{mode === 'signup' ? 'In einer Minute startklar. Deine Pläne bleiben verschlüsselt auf diesem Gerät, ohne Server und ohne Tracking.' : 'Melde dich an, um an deinen Plänen weiterzuarbeiten.'}</p>

        <div className="seg auth-seg" role="tablist" aria-label="Anmelden oder registrieren">
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => switchMode('signup')}>
            Registrieren
          </button>
          <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'on' : ''} onClick={() => switchMode('signin')}>
            Anmelden
          </button>
        </div>

        <form className="auth-form" onSubmit={submit} noValidate>
          {mode === 'signup' && <Field label="Name (freiwillig)" value={name} onChange={setName} autoComplete="nickname" maxLength={80} />}
          <Field label="E-Mail" type="email" value={email} onChange={setEmail} autoComplete={mode === 'signup' ? 'email' : 'username'} error={emailError} />
          <Field
            label="Passwort"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            error={pwError}
            hint={mode === 'signup' ? <PasswordMeter password={password} email={email} /> : undefined}
          />

          {mode === 'signup' && guestHomes > 0 && (
            <label className="af-check">
              <input type="checkbox" checked={takeGuest} onChange={(e) => setTakeGuest(e.target.checked)} />
              <span>
                {guestHomes === 1 ? 'Meinen bisherigen Plan' : `Meine ${guestHomes} bisherigen Pläne`} ins Konto übernehmen
              </span>
            </label>
          )}

          {mode === 'signup' && (
            <label className={`af-check${consentError ? ' has-error' : ''}`}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-invalid={consentError} />
              <span>
                Ich habe den{' '}
                <button type="button" className="link" onClick={() => s.setPrivacyOpen(true)}>
                  Datenschutzhinweis
                </button>{' '}
                gelesen und bin mit der Verarbeitung meiner Angaben einverstanden.
              </span>
            </label>
          )}

          <label className="toggle">
            <span>Angemeldet bleiben</span>
            <input type="checkbox" role="switch" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="primary auth-submit" disabled={busy}>
            {busy ? <span className="spinner" aria-label="Bitte warten" /> : mode === 'signup' ? 'Konto erstellen' : 'Anmelden'}
          </button>

          {mode === 'signin' && (
            <button type="button" className="link center" onClick={() => setForgotOpen(true)}>
              Passwort vergessen?
            </button>
          )}
        </form>

        <div className="auth-or">
          <span>oder</span>
        </div>
        <button type="button" className="ghost auth-guest" onClick={() => s.continueAsGuest()}>
          Ohne Konto ausprobieren
        </button>

        <footer className="auth-trust">
          <span>
            <AIcon name="device" size={16} /> Bleibt auf deinem Gerät
          </span>
          <span>
            <AIcon name="lock" size={16} /> Verschlüsselt
          </span>
          <span>
            <AIcon name="shield" size={16} /> Kein Tracking
          </span>
        </footer>
        <button type="button" className="link small center" onClick={() => s.setPrivacyOpen(true)}>
          Datenschutzhinweis
        </button>
      </section>

      {forgotOpen && <ForgotPassword email={email} onClose={() => setForgotOpen(false)} />}
    </main>
  )
}

/** Lokal gibt es keinen Link per Mail: Das verschlüsselte Konto kann nur entfernt und neu angelegt werden. */
function ForgotPassword({ email: initial, onClose }: { email: string; onClose: () => void }) {
  const forget = useSession((s) => s.forgetAccount)
  const [email, setEmail] = useState(initial)
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  const valid = isEmail(email) && confirm.trim().toUpperCase() === 'LÖSCHEN'
  return (
    <Sheet title="Passwort vergessen" onClose={onClose}>
      {done ? (
        <div className="stack">
          <p>Falls es zu dieser Adresse ein Konto auf diesem Gerät gab, ist es jetzt samt Plänen entfernt. Du kannst dich neu registrieren.</p>
          <button type="button" className="primary" onClick={onClose}>
            Fertig
          </button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!valid) return
            await forget(email)
            setDone(true)
          }}
        >
          <p>
            Deine Daten sind mit deinem Passwort verschlüsselt und liegen nur auf diesem Gerät. Darum kann niemand, auch nicht die App, dein Passwort zurücksetzen.
          </p>
          <p className="muted">Du kannst das Konto auf diesem Gerät entfernen und neu beginnen. Dabei werden alle Pläne dieses Kontos gelöscht.</p>
          <Field label="E-Mail des Kontos" type="email" value={email} onChange={setEmail} autoComplete="username" />
          <Field label="Zum Bestätigen LÖSCHEN eingeben" value={confirm} onChange={setConfirm} autoComplete="off" />
          <button type="submit" className="danger-solid" disabled={!valid}>
            Konto auf diesem Gerät entfernen
          </button>
        </form>
      )}
    </Sheet>
  )
}
