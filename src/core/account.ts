/**
 * Regeln rund um Benutzerkonten, ohne Netz und ohne Browser-APIs.
 * Passwort-Hashing passiert nie hier, sondern beim Auth-Anbieter (Server).
 */

/** Stand des Datenschutzhinweises. Bei Änderungen erhöhen, dann wird neu um Zustimmung gebeten. */
export const PRIVACY_VERSION = '2026-12-11'

/** bcrypt verarbeitet höchstens 72 Byte, längere Passwörter würden stillschweigend gekürzt */
export const PASSWORD_MIN = 10
export const PASSWORD_MAX_BYTES = 72

// Kleine Liste besonders häufiger Passwörter (Auswahl aus öffentlichen Leak-Statistiken)
const COMMON = new Set([
  '1234567890', '12345678910', '0123456789', 'qwertzuiop', 'qwertyuiop', 'passwort123', 'password123',
  'password1234', 'passwort1234', 'hallo12345', 'iloveyou123', 'abcdefghij', '1q2w3e4r5t', 'qwerty1234',
  'asdfghjkl1', '1111111111', '0000000000', 'aaaaaaaaaa', 'abc1234567', 'schalke04!', 'fussball123',
  'sommer2026', 'winter2026', 'dragon1234', 'monkey1234', 'letmein123', 'willkommen', 'willkommen1',
])

export type PasswordProblem = 'too-short' | 'too-long' | 'common' | 'contains-email' | 'repetitive'

export interface PasswordCheck {
  ok: boolean
  problems: PasswordProblem[]
  /** 0 (schwach) bis 4 (sehr stark), nur für die Anzeige */
  score: 0 | 1 | 2 | 3 | 4
}

const byteLength = (s: string) => new TextEncoder().encode(s).length

/**
 * Prüft ein Passwort nach aktuellen Empfehlungen (BSI, NIST SP 800-63B):
 * Länge zählt, keine erzwungenen Sonderzeichen, bekannte und triviale Passwörter werden abgelehnt.
 */
export function checkPassword(password: string, email = ''): PasswordCheck {
  const problems: PasswordProblem[] = []
  const lower = password.toLowerCase()
  if ([...password].length < PASSWORD_MIN) problems.push('too-short')
  if (byteLength(password) > PASSWORD_MAX_BYTES) problems.push('too-long')
  if (COMMON.has(lower)) problems.push('common')
  const local = email.split('@')[0]?.toLowerCase() ?? ''
  if (local.length >= 4 && lower.includes(local)) problems.push('contains-email')
  if (password.length > 0 && new Set(password).size <= 3) problems.push('repetitive')

  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length
  const len = [...password].length
  let score = len >= 16 ? 3 : len >= 12 ? 2 : len >= PASSWORD_MIN ? 1 : 0
  if (classes >= 3 && score > 0) score += 1
  if (problems.length) score = Math.min(score, 1)
  return { ok: problems.length === 0, problems, score: Math.min(score, 4) as PasswordCheck['score'] }
}

export const PASSWORD_MESSAGES: Record<PasswordProblem, string> = {
  'too-short': `Mindestens ${PASSWORD_MIN} Zeichen`,
  'too-long': 'Höchstens 72 Byte (etwa 72 Zeichen ohne Umlaute)',
  common: 'Dieses Passwort ist zu bekannt',
  'contains-email': 'Bitte nicht die E-Mail-Adresse verwenden',
  repetitive: 'Zu wenige verschiedene Zeichen',
}

/** Einfache, bewusst großzügige Prüfung. Die echte Prüfung ist die Bestätigungsmail. */
export function isEmail(value: string): boolean {
  const v = value.trim()
  return v.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)
}

export const normalizeEmail = (value: string) => value.trim().toLowerCase()

/** Zustimmung zum Datenschutzhinweis (Nachweis nach Art. 7 Abs. 1 DSGVO) */
export interface Consent {
  version: string
  acceptedAt: string
}

export const needsConsent = (consent: Consent | null | undefined) => !consent || consent.version !== PRIVACY_VERSION

/** Konto, wie die App es kennt. Bewusst nur das Nötigste (Datenminimierung). */
export interface Account {
  id: string
  email: string
  createdAt: string
  consent: Consent | null
}

/** Datenexport nach Art. 15 und 20 DSGVO: maschinenlesbar, vollständig, ohne Geheimnisse */
export function buildDataExport(account: Account | null, homes: unknown[], now = new Date()) {
  return {
    format: 'raumplaner-datenexport',
    version: 1,
    exportedAt: now.toISOString(),
    account: account && { id: account.id, email: account.email, createdAt: account.createdAt, consent: account.consent },
    homes,
  }
}

/** Übersetzt Fehlermeldungen des Auth-Anbieters in verständliches Deutsch, ohne preiszugeben, ob ein Konto existiert */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login') || m.includes('invalid credentials')) return 'E-Mail oder Passwort stimmt nicht.'
  if (m.includes('email not confirmed')) return 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link in der Mail.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Zu viele Versuche. Bitte warte kurz und versuche es dann erneut.'
  if (m.includes('weak') || m.includes('pwned') || m.includes('leaked')) return 'Dieses Passwort ist unsicher oder in Datenlecks aufgetaucht. Bitte wähle ein anderes.'
  if (m.includes('already registered') || m.includes('already exists')) return 'Falls zu dieser Adresse noch kein Konto besteht, kommt gleich eine Bestätigungsmail.'
  if (m.includes('network') || m.includes('fetch')) return 'Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung.'
  if (m.includes('same') && m.includes('password')) return 'Das neue Passwort muss sich vom alten unterscheiden.'
  return 'Das hat nicht geklappt. Bitte versuche es erneut.'
}
