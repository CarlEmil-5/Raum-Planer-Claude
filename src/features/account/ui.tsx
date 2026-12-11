import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { checkPassword, PASSWORD_MESSAGES } from '../../core/account'

/** Linien-Symbole für Konto und Datenschutz (24er Raster, Farbe über currentColor) */
const paths: Record<string, string> = {
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3 3.9M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7a9.6 9.6 0 005.4-1.6M9.9 9.9a3 3 0 004.2 4.2',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11',
  key: 'M14 10a4 4 0 10-3.5 4L9 16H7v2H5v2H3v-3l7.1-7.1A4 4 0 0014 10zM16 8h.01',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  check: 'M5 12l5 5 9-10',
  chevron: 'M9 6l6 6-6 6',
  device: 'M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM11 18h2',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
}

export function AIcon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="icon">
      <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

interface FieldProps {
  label: string
  type?: 'text' | 'email' | 'password'
  value: string
  onChange: (v: string) => void
  autoComplete: string
  hint?: ReactNode
  error?: string
  autoFocus?: boolean
  maxLength?: number
}

/** Eingabefeld mit schwebender Beschriftung. 16 px Schrift, damit iOS beim Antippen nicht hineinzoomt. */
export function Field({ label, type = 'text', value, onChange, autoComplete, hint, error, autoFocus, maxLength }: FieldProps) {
  const id = useId()
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  return (
    <div className={`af-field${error ? ' has-error' : ''}`}>
      <div className="af-box">
        <input
          id={id}
          type={isPw && show ? 'text' : type}
          value={value}
          placeholder=" "
          autoComplete={autoComplete}
          autoCapitalize={type === 'text' ? 'words' : 'none'}
          autoCorrect="off"
          spellCheck={false}
          inputMode={type === 'email' ? 'email' : undefined}
          autoFocus={autoFocus}
          maxLength={maxLength}
          aria-invalid={!!error}
          aria-describedby={hint || error ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <label htmlFor={id}>{label}</label>
        {isPw && (
          <button type="button" className="af-eye" onClick={() => setShow(!show)} aria-label={show ? 'Passwort verbergen' : 'Passwort anzeigen'}>
            <AIcon name={show ? 'eyeOff' : 'eye'} />
          </button>
        )}
      </div>
      {(error || hint) && (
        <div id={`${id}-hint`} className="af-hint" role={error ? 'alert' : undefined}>
          {error ?? hint}
        </div>
      )}
    </div>
  )
}

const LEVELS = ['Zu schwach', 'Schwach', 'Okay', 'Stark', 'Sehr stark']

/** Stärke-Anzeige mit konkreten Hinweisen statt starrer Regeln */
export function PasswordMeter({ password, email }: { password: string; email: string }) {
  if (!password) return <span>Mindestens 10 Zeichen. Tipp: ein kurzer Satz aus mehreren Wörtern.</span>
  const c = checkPassword(password, email)
  return (
    <span className="meter-wrap">
      <span className={`meter s${c.score}`} aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className={i < Math.max(c.score, c.ok ? 1 : 0) ? 'on' : ''} />
        ))}
      </span>
      <span>{c.problems.length ? PASSWORD_MESSAGES[c.problems[0]] : LEVELS[c.score]}</span>
    </span>
  )
}

/**
 * Blatt, das auf dem Handy von unten hereinfährt und auf großen Bildschirmen als Dialog erscheint.
 * Esc und Tippen auf den Hintergrund schließen es, der Fokus springt beim Öffnen hinein.
 */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      prev?.focus?.()
    }
  }, [onClose])
  return (
    <div className="sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`sheet${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="sheet-grip" aria-hidden="true" />
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Schließen">
            <AIcon name="close" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}
