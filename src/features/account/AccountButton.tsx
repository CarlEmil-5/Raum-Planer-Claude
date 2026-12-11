import { useSession } from '../../app/session'
import { AIcon } from './ui'
import { initials } from './util'
import './account.css'

/** Kleiner Avatar oben rechts, öffnet Konto und Datenschutz */
export function AccountButton() {
  const session = useSession((s) => s.session)
  const open = useSession((s) => s.setAccountOpen)
  return (
    <button type="button" className="avatar-btn" onClick={() => open(true)} aria-label={session ? 'Konto' : 'Ohne Konto, Konto anlegen'} title={session ? session.account.email : 'Ohne Konto'}>
      {session ? <span className="avatar">{initials(session.profile.name, session.account.email)}</span> : <span className="avatar guest"><AIcon name="user" size={18} /></span>}
    </button>
  )
}
