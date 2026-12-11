import type { Account, Consent } from '../../core/account'

/**
 * Austauschbarer Auth-Anbieter. Heute läuft alles lokal im Browser (`createLocalAuth`),
 * später kann ein Server-Anbieter (z. B. Supabase in der EU) dieselbe Schnittstelle erfüllen.
 * Die Oberfläche spricht nur mit dieser Schnittstelle, nie direkt mit Speicher oder Netz.
 */
export interface Profile {
  /** Anzeigename, freiwillig */
  name: string
}

export interface Session {
  account: Account
  profile: Profile
  /** Name des Speichers, in dem die Häuser dieses Kontos liegen */
  workspace: string
  /** Schlüssel für die Häuser dieses Kontos (nicht exportierbar, nur im Arbeitsspeicher) */
  dataKey: CryptoKey
}

export interface SignUpInput {
  email: string
  password: string
  name: string
  consent: Consent
  remember: boolean
}

export interface SignInInput {
  email: string
  password: string
  remember: boolean
}

export type AuthErrorCode = 'invalid-credentials' | 'locked' | 'weak-password' | 'invalid-email' | 'exists' | 'no-session' | 'unknown'

export class AuthError extends Error {
  readonly code: AuthErrorCode
  constructor(message: string, code: AuthErrorCode) {
    super(message)
    this.code = code
  }
}

export interface AuthProvider {
  /** 'local': alles bleibt auf diesem Gerät */
  readonly kind: 'local' | 'remote'
  /** Gespeicherte Anmeldung wiederherstellen („Angemeldet bleiben“) */
  restore(): Promise<Session | null>
  signUp(input: SignUpInput): Promise<Session>
  signIn(input: SignInInput): Promise<Session>
  signOut(): Promise<void>
  updateProfile(profile: Profile): Promise<Session>
  changePassword(current: string, next: string): Promise<void>
  acceptConsent(consent: Consent): Promise<Session>
  /** Konto und alle zugehörigen Daten endgültig löschen (Art. 17 DSGVO) */
  deleteAccount(password: string): Promise<void>
  /**
   * Passwort vergessen. Lokal lässt sich ein verschlüsseltes Konto nicht wiederherstellen:
   * Es wird samt Daten von diesem Gerät entfernt, danach kann man neu beginnen.
   * Ein Server-Anbieter würde stattdessen einen Link zum Zurücksetzen schicken.
   */
  forgetAccount(email: string): Promise<void>
}
