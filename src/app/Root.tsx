import { useEffect } from 'react'
import { needsConsent } from '../core/account'
import { AccountSheet } from '../features/account/AccountSheet'
import { AuthScreen } from '../features/account/AuthScreen'
import { ConsentUpdate } from '../features/account/ConsentUpdate'
import { PrivacyNotice } from '../features/account/PrivacyNotice'
import { App } from './App'
import { HeroArt } from './HeroArt'
import { useSession } from './session'

/** Einstieg: erst Anmeldung (oder Nutzung ohne Konto), dann die App mit dem Speicher des Kontos */
export function Root() {
  const { status, workspace, session, accountOpen, privacyOpen, init } = useSession()

  useEffect(() => {
    init()
  }, [init])

  return (
    <>
      {status === 'loading' ? (
        <div className="loading">
          <span className="spinner big" aria-label="Lädt" />
        </div>
      ) : status === 'signed-out' ? (
        <AuthScreen hero={<HeroArt />} />
      ) : (
        <App key={workspace ?? 'none'} />
      )}
      {status !== 'signed-out' && status !== 'loading' && accountOpen && <AccountSheet />}
      {session && needsConsent(session.account.consent) && <ConsentUpdate />}
      {privacyOpen && <PrivacyNotice />}
    </>
  )
}
