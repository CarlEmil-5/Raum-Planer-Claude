import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { PRIVACY_VERSION } from '../../core/account'
import { createLocalAuth, lockMs, workspaceFor } from './local'

const consent = { version: PRIVACY_VERSION, acceptedAt: '2026-12-11T10:00:00.000Z' }
let n = 0
// Wenige Durchläufe, damit die Tests schnell bleiben; die App nutzt 600 000
const make = (now?: () => number) => {
  const dbName = `konten-test-${++n}`
  return { dbName, auth: createLocalAuth({ dbName, iterations: 1000, now }) }
}
const signUp = (auth: ReturnType<typeof make>['auth'], remember = true) =>
  auth.signUp({ email: ' Emil@Example.de ', password: 'blaue lampe im flur', name: 'Emil', consent, remember })

describe('lokale Konten', () => {
  it('registriert, meldet ab und wieder an', async () => {
    const { auth } = make()
    const s = await signUp(auth)
    expect(s.account.email).toBe('emil@example.de')
    expect(s.profile.name).toBe('Emil')
    expect(s.workspace).toBe(workspaceFor(s.account.id))
    await auth.signOut()
    expect(await auth.restore()).toBeNull()
    const again = await auth.signIn({ email: 'emil@example.de', password: 'blaue lampe im flur', remember: false })
    expect(again.account.id).toBe(s.account.id)
  })

  it('speichert E-Mail, Name und Passwort nie im Klartext', async () => {
    const { auth, dbName } = make()
    await signUp(auth)
    const db = new Dexie(dbName)
    db.version(1).stores({ users: 'id, &emailHash', sessions: 'id' })
    const raw = JSON.stringify(await db.table('users').toArray())
    expect(raw).not.toMatch(/emil@example\.de|Emil|blaue lampe/i)
    db.close()
  })

  it('verhindert doppelte Konten und schwache Passwörter', async () => {
    const { auth } = make()
    await signUp(auth)
    await expect(signUp(auth)).rejects.toMatchObject({ code: 'exists' })
    await expect(auth.signUp({ email: 'b@c.de', password: 'kurz', name: '', consent, remember: false })).rejects.toMatchObject({ code: 'weak-password' })
    await expect(auth.signUp({ email: 'kaputt', password: 'blaue lampe im flur', name: '', consent, remember: false })).rejects.toMatchObject({ code: 'invalid-email' })
  })

  it('gibt bei falscher E-Mail und falschem Passwort dieselbe Meldung', async () => {
    const { auth } = make()
    await signUp(auth)
    const a = await auth.signIn({ email: 'nicht@da.de', password: 'blaue lampe im flur', remember: false }).catch((e) => e)
    const b = await auth.signIn({ email: 'emil@example.de', password: 'falsches passwort', remember: false }).catch((e) => e)
    expect(a.message).toBe(b.message)
  })

  it('sperrt nach mehreren Fehlversuchen', async () => {
    let t = 1_000_000
    const { auth } = make(() => t)
    await signUp(auth, false)
    for (let i = 0; i < 5; i++) await auth.signIn({ email: 'emil@example.de', password: 'falsch falsch', remember: false }).catch(() => {})
    await expect(auth.signIn({ email: 'emil@example.de', password: 'blaue lampe im flur', remember: false })).rejects.toMatchObject({ code: 'locked' })
    t += 31_000
    await expect(auth.signIn({ email: 'emil@example.de', password: 'blaue lampe im flur', remember: false })).resolves.toBeTruthy()
    expect(lockMs(4)).toBe(0)
    expect(lockMs(20)).toBe(15 * 60_000)
  })

  it('bleibt angemeldet nur mit „Angemeldet bleiben“ und nur 30 Tage', async () => {
    let t = 1_000_000
    const a = make(() => t)
    await signUp(a.auth, true)
    const restored = await createLocalAuth({ dbName: a.dbName, iterations: 1000, now: () => t }).restore()
    expect(restored?.account.email).toBe('emil@example.de')
    t += 31 * 86_400_000
    expect(await createLocalAuth({ dbName: a.dbName, iterations: 1000, now: () => t }).restore()).toBeNull()

    const b = make()
    await signUp(b.auth, false)
    expect(await createLocalAuth({ dbName: b.dbName, iterations: 1000 }).restore()).toBeNull()
  })

  it('ändert Passwort, Name und Einwilligung', async () => {
    const { auth } = make()
    await signUp(auth)
    await expect(auth.changePassword('falsch falsch', 'neue lampe im keller')).rejects.toMatchObject({ code: 'invalid-credentials' })
    await auth.changePassword('blaue lampe im flur', 'neue lampe im keller')
    expect((await auth.updateProfile({ name: 'Carl' })).profile.name).toBe('Carl')
    const s = await auth.acceptConsent({ version: PRIVACY_VERSION, acceptedAt: '2026-12-12T00:00:00.000Z' })
    expect(s.account.consent?.acceptedAt).toBe('2026-12-12T00:00:00.000Z')
    await auth.signOut()
    const back = await auth.signIn({ email: 'emil@example.de', password: 'neue lampe im keller', remember: false })
    expect(back.profile.name).toBe('Carl')
  })

  it('löscht das Konto samt Häusern', async () => {
    const { auth } = make()
    const s = await signUp(auth)
    const ws = new Dexie(s.workspace)
    ws.version(1).stores({ homes: 'id' })
    await ws.table('homes').put({ id: 'h1' })
    ws.close()
    await expect(auth.deleteAccount('falsch falsch')).rejects.toMatchObject({ code: 'invalid-credentials' })
    await auth.deleteAccount('blaue lampe im flur')
    expect(await Dexie.exists(s.workspace)).toBe(false)
    expect(await auth.restore()).toBeNull()
    await expect(auth.signIn({ email: 'emil@example.de', password: 'blaue lampe im flur', remember: false })).rejects.toMatchObject({ code: 'invalid-credentials' })
  })

  it('entfernt ein Konto bei vergessenem Passwort samt Daten', async () => {
    const { auth } = make()
    const s = await signUp(auth)
    await auth.signOut()
    await auth.forgetAccount('EMIL@example.de')
    expect(await Dexie.exists(s.workspace)).toBe(false)
    const fresh = await signUp(auth)
    expect(fresh.account.id).not.toBe(s.account.id)
  })
})
