import { ERR_CANNOT_CONNECT, ERR_HASS_HOST_REQUIRED, ERR_INVALID_AUTH, ERR_INVALID_HTTPS_TO_HTTP, getAuth, type AuthData } from 'home-assistant-js-websocket'
import { useEffect } from 'react'
import { create } from 'zustand'
import { open, seal, type Sealed } from '../infra/auth/crypto'
import { registerProvider, removeProvider } from '../infra/devices'
import { connectHomeAssistant, type HaProvider } from '../infra/devices/homeAssistant'
import { useSession } from './session'

/**
 * Verbindung zu Home Assistant: Anmeldung über OAuth (mit PKCE) bei Home Assistant selbst, die App sieht nie ein Passwort.
 * Adresse und Zugangsschlüssel liegen nur verschlüsselt mit dem Schlüssel des Kontos im Browser (ADR 0007),
 * deshalb geht das nur mit Konto, nicht im Gastmodus.
 */

export type HaStatus = 'off' | 'connecting' | 'connected' | 'error'

interface HaState {
  status: HaStatus
  url?: string
  error?: string
  provider?: HaProvider
}

export const useHa = create<HaState>(() => ({ status: 'off' }))

const storeKey = (workspace: string) => `raumplaner.ha.${workspace}`

async function loadTokens(workspace: string, key: CryptoKey): Promise<AuthData | undefined> {
  try {
    const raw = localStorage.getItem(storeKey(workspace))
    return raw ? await open<AuthData>(JSON.parse(raw) as Sealed, key) : undefined
  } catch {
    return undefined
  }
}

async function saveTokens(workspace: string, key: CryptoKey, data: AuthData | null): Promise<void> {
  if (!data) localStorage.removeItem(storeKey(workspace))
  else localStorage.setItem(storeKey(workspace), JSON.stringify(await seal(data, key)))
}

/** Verständliche Fehlermeldung */
export function haErrorText(err: unknown): string {
  if (err === ERR_INVALID_HTTPS_TO_HTTP) return 'Die App läuft über https, Home Assistant nur über http. Browser verbieten diese Verbindung. Home Assistant über https erreichbar machen (z. B. Nabu Casa oder Tailscale mit Zertifikat).'
  if (err === ERR_INVALID_AUTH) return 'Die Anmeldung ist abgelaufen. Bitte neu verbinden.'
  if (err === ERR_CANNOT_CONNECT) return 'Home Assistant ist nicht erreichbar.'
  if (err === ERR_HASS_HOST_REQUIRED) return 'Bitte die Adresse von Home Assistant eingeben.'
  return 'Verbindung fehlgeschlagen. Ist die Adresse richtig und diese App in Home Assistant unter http → cors_allowed_origins freigegeben?'
}

/** Mit der gespeicherten Anmeldung (oder direkt nach der Rückkehr vom Login) verbinden */
async function resume(workspace: string, key: CryptoKey): Promise<void> {
  const callback = new URLSearchParams(location.search).has('auth_callback')
  const stored = await loadTokens(workspace, key)
  if (!callback && !stored) return
  useHa.setState({ status: 'connecting', url: stored?.hassUrl })
  try {
    const auth = await getAuth({ hassUrl: stored?.hassUrl, loadTokens: async () => stored, saveTokens: (d) => void saveTokens(workspace, key, d) })
    if (callback) history.replaceState(null, '', location.pathname + location.hash)
    const provider = await connectHomeAssistant(auth)
    useHa.getState().provider?.close()
    registerProvider(provider)
    useHa.setState({ status: 'connected', url: auth.data.hassUrl, provider, error: undefined })
  } catch (err) {
    if (callback) history.replaceState(null, '', location.pathname + location.hash)
    useHa.setState({ status: 'error', error: haErrorText(err), provider: undefined })
  }
}

/** Anmeldung bei Home Assistant starten: leitet zur Anmeldeseite von Home Assistant und wieder zurück */
export async function connectHa(url: string): Promise<void> {
  const session = useSession.getState().session
  if (!session) return
  const hassUrl = url.trim().replace(/\/+$/, '')
  if (!/^https?:\/\/[^\s/]+/.test(hassUrl)) {
    useHa.setState({ status: 'error', error: 'Bitte eine Adresse wie https://mein-zuhause.ui.nabu.casa eingeben.' })
    return
  }
  useHa.setState({ status: 'connecting', url: hassUrl, error: undefined })
  try {
    // Leitet weiter; das Versprechen erfüllt sich erst nach der Rückkehr (dann über resume)
    await getAuth({ hassUrl, saveTokens: (d) => void saveTokens(session.workspace, session.dataKey, d) })
  } catch (err) {
    useHa.setState({ status: 'error', error: haErrorText(err) })
  }
}

/** Verbindung trennen und gespeicherte Anmeldung löschen */
export function disconnectHa(): void {
  const session = useSession.getState().session
  useHa.getState().provider?.close()
  removeProvider('home_assistant')
  if (session) localStorage.removeItem(storeKey(session.workspace))
  useHa.setState({ status: 'off', url: undefined, error: undefined, provider: undefined })
}

/** Einmal in der App: verbindet nach der Anmeldung am Konto automatisch, trennt beim Abmelden */
export function useHomeAssistant(): void {
  const session = useSession((s) => s.session)
  useEffect(() => {
    if (!session) {
      if (useHa.getState().provider) {
        useHa.getState().provider?.close()
        removeProvider('home_assistant')
        useHa.setState({ status: 'off', provider: undefined, url: undefined })
      }
      return
    }
    void resume(session.workspace, session.dataKey)
  }, [session])
}
