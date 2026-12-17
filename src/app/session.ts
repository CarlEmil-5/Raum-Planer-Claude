import { create } from 'zustand'
import { buildDataExport, PRIVACY_VERSION, type Consent } from '../core/account'
import { createLocalAuth } from '../infra/auth/local'
import { AuthError, type AuthProvider, type Profile, type Session, type SignInInput, type SignUpInput } from '../infra/auth/types'
import { createSecureRepository } from '../infra/secureStorage'
import { createLocalRepository, type HomeRepository } from '../infra/storage'
import { deleteWorkspace, exportableHomes, moveAll } from '../infra/transfer'
import { useStore } from './store'

/** Speicher für die Nutzung ohne Konto (bisheriger Speicher, damit vorhandene Pläne bleiben) */
export const GUEST_WORKSPACE = 'raumplaner'
const GUEST_KEY = 'raumplaner.guest'

/** Gast: bisheriger, unverschlüsselter Speicher. Konto: eigener, verschlüsselter Speicher. */
const repoFor = (session: Session | null): HomeRepository => (session ? createSecureRepository(session.workspace, session.dataKey) : createLocalRepository(GUEST_WORKSPACE))
const guestRepo = () => repoFor(null)

export type AuthStatus = 'loading' | 'signed-out' | 'guest' | 'signed-in'

interface SessionState {
  provider: AuthProvider
  status: AuthStatus
  session: Session | null
  /** Speicher, der gerade offen ist */
  workspace: string | null
  accountOpen: boolean
  privacyOpen: boolean
  init: () => Promise<void>
  signIn: (input: SignInInput) => Promise<void>
  /** takeGuestHomes: bisherige Pläne ohne Konto ins neue Konto übernehmen */
  signUp: (input: Omit<SignUpInput, 'consent'>, takeGuestHomes: boolean) => Promise<void>
  continueAsGuest: () => Promise<void>
  /** Zur Anmeldung zurück (aus der Nutzung ohne Konto heraus) */
  showSignIn: () => Promise<void>
  signOut: () => Promise<void>
  updateProfile: (p: Profile) => Promise<void>
  changePassword: (current: string, next: string) => Promise<void>
  acceptConsent: () => Promise<void>
  deleteAccount: (password: string) => Promise<void>
  forgetAccount: (email: string) => Promise<void>
  /** Alle eigenen Daten als JSON-Datei (Art. 15 und 20 DSGVO) */
  exportData: () => Promise<{ name: string; blob: Blob }>
  /** Alle Pläne der Nutzung ohne Konto auf diesem Gerät löschen */
  deleteGuestData: () => Promise<void>
  setAccountOpen: (open: boolean) => void
  setPrivacyOpen: (open: boolean) => void
}

const readFlag = (key: string) => {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
const writeFlag = (key: string, on: boolean) => {
  try {
    if (on) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch {
    /* ohne localStorage geht es auch */
  }
}

export const consentNow = (): Consent => ({ version: PRIVACY_VERSION, acceptedAt: new Date().toISOString() })

export const useSession = create<SessionState>((set, get) => {
  const open = async (status: AuthStatus, session: Session | null) => {
    const workspace = session ? session.workspace : status === 'guest' ? GUEST_WORKSPACE : null
    if (workspace && workspace !== get().workspace) await useStore.getState().switchWorkspace(repoFor(session))
    set({ status, session, workspace })
  }

  return {
    provider: createLocalAuth(),
    status: 'loading',
    session: null,
    workspace: null,
    accountOpen: false,
    privacyOpen: false,

    async init() {
      let session: Session | null = null
      try {
        session = await get().provider.restore()
      } catch (e) {
        // IndexedDB gesperrt (z. B. eingebettete Vorschau): ohne Konto weiterarbeiten
        console.warn('Konten nicht verfügbar', e)
        return open('guest', null)
      }
      if (session) return open('signed-in', session)
      return open(readFlag(GUEST_KEY) ? 'guest' : 'signed-out', null)
    },

    async signIn(input) {
      const session = await get().provider.signIn(input)
      writeFlag(GUEST_KEY, false)
      await open('signed-in', session)
    },

    async signUp(input, takeGuestHomes) {
      const session = await get().provider.signUp({ ...input, consent: consentNow() })
      if (takeGuestHomes) {
        await useStore.getState().switchWorkspace(guestRepo())
        await moveAll(guestRepo(), repoFor(session)).catch((e) => console.error('Übernahme fehlgeschlagen', e))
        set({ workspace: null })
      }
      writeFlag(GUEST_KEY, false)
      await open('signed-in', session)
    },

    async continueAsGuest() {
      writeFlag(GUEST_KEY, true)
      await open('guest', null)
    },

    async showSignIn() {
      writeFlag(GUEST_KEY, false)
      await useStore.getState().switchWorkspace(guestRepo())
      set({ status: 'signed-out', session: null, workspace: null, accountOpen: false })
    },

    async signOut() {
      await useStore.getState().switchWorkspace(guestRepo())
      await get().provider.signOut()
      set({ status: 'signed-out', session: null, workspace: null, accountOpen: false })
    },

    async updateProfile(p) {
      set({ session: await get().provider.updateProfile(p) })
    },

    changePassword: (current, next) => get().provider.changePassword(current, next),

    async acceptConsent() {
      set({ session: await get().provider.acceptConsent(consentNow()) })
    },

    async deleteAccount(password) {
      // Erst den offenen Speicher schließen, sonst blockiert er das Löschen
      await useStore.getState().switchWorkspace(guestRepo())
      set({ status: 'loading', workspace: GUEST_WORKSPACE })
      try {
        const ws = get().session?.workspace
        await get().provider.deleteAccount(password)
        // Gespeicherte Home-Assistant-Anmeldung dieses Kontos gleich mit löschen
        if (ws) localStorage.removeItem(`raumplaner.ha.${ws}`)
      } catch (e) {
        const s = get().session
        set({ workspace: null })
        if (s) await open('signed-in', s)
        throw e
      }
      set({ status: 'signed-out', session: null, workspace: null, accountOpen: false })
    },

    forgetAccount: (email) => get().provider.forgetAccount(email),

    async exportData() {
      const { homes, images } = await exportableHomes(useStore.getState().repo)
      const data = { ...buildDataExport(get().session?.account ?? null, homes), profile: get().session?.profile ?? null, images }
      const date = new Date().toISOString().slice(0, 10)
      return { name: `raumplaner-daten-${date}.json`, blob: new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }) }
    },

    async deleteGuestData() {
      const { status, session } = get()
      await useStore.getState().switchWorkspace(guestRepo())
      set({ status: 'loading', workspace: null })
      await deleteWorkspace(GUEST_WORKSPACE)
      await open(status, session)
    },

    setAccountOpen: (accountOpen) => set({ accountOpen }),
    setPrivacyOpen: (privacyOpen) => set({ privacyOpen }),
  }
})

export { AuthError }
