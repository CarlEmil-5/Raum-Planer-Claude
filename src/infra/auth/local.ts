import Dexie, { type Table } from 'dexie'
import { checkPassword, isEmail, normalizeEmail, type Consent } from '../../core/account'
import { newId } from '../../core/model'
import { derivePassword, equalBytes, fromB64, hashEmail, newDataKey, open, PBKDF2_ITERATIONS, randomBytes, seal, toB64, unwrapDataKey, wrapDataKey, type Sealed } from './crypto'
import { AuthError, type AuthProvider, type Profile, type Session } from './types'

/**
 * Lokale Konten: Registrierung, Anmeldung und Datenschutz-Funktionen laufen vollständig im Browser.
 * Es verlässt nichts das Gerät. Die Häuser jedes Kontos liegen in einem eigenen Speicher (`workspace`).
 */
interface UserRecord {
  id: string
  /** SHA-256 der normalisierten E-Mail, zum Wiederfinden ohne Klartext */
  emailHash: string
  salt: string
  iterations: number
  verifier: string
  /** Datenschlüssel, eingepackt mit dem Passwort-Schlüssel */
  wrappedKey: string
  /** E-Mail und Name, verschlüsselt */
  personal: Sealed
  consent: Consent
  createdAt: string
  failed: number
  lockedUntil: number
}

interface SessionRecord {
  id: 'current'
  userId: string
  /** Nicht exportierbarer Schlüssel: nutzbar, aber nicht auslesbar */
  key: CryptoKey
  expiresAt: number
}

interface Personal {
  email: string
  name: string
}

class AccountsDb extends Dexie {
  users!: Table<UserRecord, string>
  sessions!: Table<SessionRecord, string>
  constructor(name: string) {
    super(name)
    this.version(1).stores({ users: 'id, &emailHash', sessions: 'id' })
  }
}

const REMEMBER_DAYS = 30
const MAX_FREE_ATTEMPTS = 5
export const workspaceFor = (userId: string) => `raumplaner-u-${userId}`

/** Sperrzeit nach Fehlversuchen: ab dem 5. Fehlversuch 30 s, dann verdoppelt, höchstens 15 min */
export function lockMs(failed: number): number {
  if (failed < MAX_FREE_ATTEMPTS) return 0
  return Math.min(30_000 * 2 ** (failed - MAX_FREE_ATTEMPTS), 15 * 60_000)
}

export interface LocalAuthOptions {
  dbName?: string
  iterations?: number
  now?: () => number
}

export function createLocalAuth(opts: LocalAuthOptions = {}): AuthProvider {
  const db = new AccountsDb(opts.dbName ?? 'raumplaner-konten')
  const iterations = opts.iterations ?? PBKDF2_ITERATIONS
  const now = opts.now ?? (() => Date.now())
  // Aktive Anmeldung im Arbeitsspeicher (auch ohne „Angemeldet bleiben“)
  let current: { user: UserRecord; key: CryptoKey; personal: Personal } | null = null

  const toSession = (): Session => {
    if (!current) throw new AuthError('Nicht angemeldet', 'no-session')
    const { user, personal, key } = current
    return {
      dataKey: key,
      account: { id: user.id, email: personal.email, createdAt: user.createdAt, consent: user.consent },
      profile: { name: personal.name },
      workspace: workspaceFor(user.id),
    }
  }

  const startSession = async (user: UserRecord, key: CryptoKey, remember: boolean) => {
    const personal = await open<Personal>(user.personal, key)
    current = { user, key, personal }
    await db.sessions.clear()
    if (remember) await db.sessions.put({ id: 'current', userId: user.id, key, expiresAt: now() + REMEMBER_DAYS * 86_400_000 })
    return toSession()
  }

  /** Prüft das Passwort und liefert den Passwort-Schlüssel. Zählt Fehlversuche und sperrt bei Bedarf. */
  const verify = async (user: UserRecord, password: string) => {
    if (user.lockedUntil > now()) {
      const s = Math.ceil((user.lockedUntil - now()) / 1000)
      throw new AuthError(`Zu viele Fehlversuche. Bitte warte ${s} Sekunden.`, 'locked')
    }
    const m = await derivePassword(password, fromB64(user.salt), user.iterations)
    if (!equalBytes(m.verifier, fromB64(user.verifier))) {
      const failed = user.failed + 1
      await db.users.update(user.id, { failed, lockedUntil: now() + lockMs(failed) })
      throw new AuthError('E-Mail oder Passwort stimmt nicht.', 'invalid-credentials')
    }
    if (user.failed) await db.users.update(user.id, { failed: 0, lockedUntil: 0 })
    return m
  }

  const requireCurrent = async () => {
    if (!current) throw new AuthError('Nicht angemeldet', 'no-session')
    const fresh = await db.users.get(current.user.id)
    if (!fresh) throw new AuthError('Konto nicht gefunden', 'no-session')
    current.user = fresh
    return current
  }

  return {
    kind: 'local',

    async restore() {
      const s = await db.sessions.get('current')
      if (!s) return null
      const user = await db.users.get(s.userId)
      if (!user || s.expiresAt < now()) {
        await db.sessions.clear()
        return null
      }
      try {
        return await startSession(user, s.key, true)
      } catch {
        await db.sessions.clear()
        return null
      }
    },

    async signUp({ email, password, name, consent, remember }) {
      const mail = normalizeEmail(email)
      if (!isEmail(mail)) throw new AuthError('Bitte gib eine gültige E-Mail-Adresse ein.', 'invalid-email')
      const check = checkPassword(password, mail)
      if (!check.ok) throw new AuthError('Das Passwort erfüllt die Anforderungen nicht.', 'weak-password')
      const emailHash = await hashEmail(mail)
      if (await db.users.where('emailHash').equals(emailHash).first()) {
        throw new AuthError('Zu dieser E-Mail gibt es auf diesem Gerät schon ein Konto. Melde dich an.', 'exists')
      }
      const salt = randomBytes(16)
      const m = await derivePassword(password, salt, iterations)
      const exportable = await newDataKey()
      const wrappedKey = await wrapDataKey(exportable, m.wrapKey)
      // Ab hier nur noch die nicht exportierbare Fassung verwenden
      const key = await unwrapDataKey(wrappedKey, m.wrapKey)
      const user: UserRecord = {
        id: newId(),
        emailHash,
        salt: toB64(salt),
        iterations,
        verifier: toB64(m.verifier),
        wrappedKey,
        personal: await seal({ email: mail, name: name.trim().slice(0, 80) } satisfies Personal, key),
        consent,
        createdAt: new Date(now()).toISOString(),
        failed: 0,
        lockedUntil: 0,
      }
      await db.users.add(user)
      return startSession(user, key, remember)
    },

    async signIn({ email, password, remember }) {
      const mail = normalizeEmail(email)
      const user = isEmail(mail) ? await db.users.where('emailHash').equals(await hashEmail(mail)).first() : undefined
      if (!user) {
        // Gleiche Rechenzeit wie bei einem echten Konto, damit nicht erkennbar ist, ob es die Adresse gibt
        await derivePassword(password, randomBytes(16), iterations)
        throw new AuthError('E-Mail oder Passwort stimmt nicht.', 'invalid-credentials')
      }
      const m = await verify(user, password)
      const key = await unwrapDataKey(user.wrappedKey, m.wrapKey)
      return startSession({ ...user, failed: 0, lockedUntil: 0 }, key, remember)
    },

    async signOut() {
      current = null
      await db.sessions.clear()
    },

    async updateProfile(profile: Profile) {
      const c = await requireCurrent()
      const personal = { ...c.personal, name: profile.name.trim().slice(0, 80) }
      const sealed = await seal(personal, c.key)
      await db.users.update(c.user.id, { personal: sealed })
      c.personal = personal
      c.user = { ...c.user, personal: sealed }
      return toSession()
    },

    async changePassword(currentPassword, next) {
      const c = await requireCurrent()
      if (!checkPassword(next, c.personal.email).ok) throw new AuthError('Das neue Passwort erfüllt die Anforderungen nicht.', 'weak-password')
      const old = await verify(c.user, currentPassword)
      // Datenschlüssel bleibt gleich, er wird nur mit dem neuen Passwort neu eingepackt
      const dataKey = await unwrapDataKey(c.user.wrappedKey, old.wrapKey, true)
      const salt = randomBytes(16)
      const m = await derivePassword(next, salt, iterations)
      const wrappedKey = await wrapDataKey(dataKey, m.wrapKey)
      await db.users.update(c.user.id, { salt: toB64(salt), iterations, verifier: toB64(m.verifier), wrappedKey })
      c.user = { ...c.user, salt: toB64(salt), iterations, verifier: toB64(m.verifier), wrappedKey }
    },

    async acceptConsent(consent) {
      const c = await requireCurrent()
      await db.users.update(c.user.id, { consent })
      c.user = { ...c.user, consent }
      return toSession()
    },

    async deleteAccount(password) {
      const c = await requireCurrent()
      await verify(c.user, password)
      const id = c.user.id
      await db.transaction('rw', db.users, db.sessions, async () => {
        await db.users.delete(id)
        await db.sessions.clear()
      })
      current = null
      // Alle Häuser und Bilder des Kontos
      await Dexie.delete(workspaceFor(id))
    },

    async forgetAccount(email) {
      const mail = normalizeEmail(email)
      if (!isEmail(mail)) return
      const user = await db.users.where('emailHash').equals(await hashEmail(mail)).first()
      if (!user) return
      await db.transaction('rw', db.users, db.sessions, async () => {
        await db.users.delete(user.id)
        const s = await db.sessions.get('current')
        if (s?.userId === user.id) await db.sessions.clear()
      })
      if (current?.user.id === user.id) current = null
      await Dexie.delete(workspaceFor(user.id))
    },
  }
}
