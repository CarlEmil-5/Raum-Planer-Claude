import { describe, expect, it } from 'vitest'
import { buildDataExport, checkPassword, friendlyAuthError, isEmail, needsConsent, normalizeEmail, PRIVACY_VERSION } from './account'

describe('checkPassword', () => {
  it('lehnt kurze Passwörter ab', () => {
    const r = checkPassword('kurz1!')
    expect(r.ok).toBe(false)
    expect(r.problems).toContain('too-short')
    expect(r.score).toBe(0)
  })
  it('lehnt bekannte Passwörter ab, egal ob groß oder klein', () => {
    expect(checkPassword('Passwort123').problems).toContain('common')
  })
  it('lehnt Passwörter mit der E-Mail ab', () => {
    expect(checkPassword('emil.mueller-2026', 'emil.mueller@example.org').problems).toContain('contains-email')
  })
  it('lehnt eintönige Passwörter ab', () => {
    expect(checkPassword('abababababab').problems).toContain('repetitive')
  })
  it('lehnt mehr als 72 Byte ab (bcrypt-Grenze), auch durch Umlaute', () => {
    expect(checkPassword('ä'.repeat(37)).problems).toContain('too-long')
    expect(checkPassword('ä'.repeat(36)).problems).not.toContain('too-long')
  })
  it('akzeptiert lange Passphrasen ohne Sonderzeichenzwang', () => {
    const r = checkPassword('blaue lampe tanzt im flur')
    expect(r.ok).toBe(true)
    expect(r.score).toBeGreaterThanOrEqual(3)
  })
  it('bewertet gemischte Zeichen höher', () => {
    expect(checkPassword('Lampe-Flur-77').score).toBeGreaterThan(checkPassword('lampeflurxy').score)
  })
})

describe('E-Mail', () => {
  it('prüft das Format großzügig', () => {
    expect(isEmail('a@b.de')).toBe(true)
    expect(isEmail(' name+tag@sub.example.com ')).toBe(true)
    expect(isEmail('kein-at.de')).toBe(false)
    expect(isEmail('a@b')).toBe(false)
    expect(isEmail('a b@c.de')).toBe(false)
  })
  it('normalisiert', () => {
    expect(normalizeEmail('  Emil@Example.DE ')).toBe('emil@example.de')
  })
})

describe('Einwilligung und Export', () => {
  it('fragt neu, wenn sich der Hinweis ändert', () => {
    expect(needsConsent(null)).toBe(true)
    expect(needsConsent({ version: '2000-01-01', acceptedAt: '2000-01-01T00:00:00Z' })).toBe(true)
    expect(needsConsent({ version: PRIVACY_VERSION, acceptedAt: '2026-12-11T00:00:00Z' })).toBe(false)
  })
  it('exportiert Konto und Häuser maschinenlesbar', () => {
    const now = new Date('2026-12-11T10:00:00Z')
    const out = buildDataExport({ id: 'u1', email: 'a@b.de', createdAt: '2026-01-01', consent: null }, [{ id: 'h1' }], now)
    expect(out.exportedAt).toBe('2026-12-11T10:00:00.000Z')
    expect(out.account?.email).toBe('a@b.de')
    expect(out.homes).toHaveLength(1)
    expect(JSON.parse(JSON.stringify(out))).toEqual(out)
  })
  it('verrät bei der Anmeldung nicht, ob es ein Konto gibt', () => {
    expect(friendlyAuthError('Invalid login credentials')).toBe('E-Mail oder Passwort stimmt nicht.')
    expect(friendlyAuthError('User already registered')).not.toMatch(/existiert/)
  })
})
