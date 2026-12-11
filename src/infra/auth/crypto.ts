/**
 * Kryptografie für lokale Konten, nur mit der Web Crypto API des Browsers.
 *
 * - Passwort: PBKDF2-SHA-256 mit 600 000 Durchläufen (OWASP-Empfehlung) und zufälligem Salz.
 *   Aus einem Durchlauf entstehen 64 Byte: die ersten 32 dienen zum Prüfen des Passworts,
 *   die zweiten 32 als Schlüssel, der den eigentlichen Datenschlüssel einpackt (AES-KW).
 * - Persönliche Angaben (E-Mail, Name) liegen nur verschlüsselt vor (AES-GCM 256).
 * - Die E-Mail wird zum Wiederfinden des Kontos nur als Hash gespeichert.
 */
export const PBKDF2_ITERATIONS = 600_000

const enc = new TextEncoder()
const dec = new TextDecoder()

export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))

export function toB64(bytes: Uint8Array | ArrayBuffer): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i])
  return btoa(s)
}
export function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** Vergleich in konstanter Zeit, damit die Laufzeit nichts über das Passwort verrät */
export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export async function hashEmail(normalizedEmail: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`raumplaner:konto:${normalizedEmail}`))
  return toB64(digest)
}

export interface PasswordMaterial {
  verifier: Uint8Array
  wrapKey: CryptoKey
}

export async function derivePassword(password: string, salt: Uint8Array<ArrayBuffer>, iterations = PBKDF2_ITERATIONS): Promise<PasswordMaterial> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 512))
  const wrapKey = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-KW', false, ['wrapKey', 'unwrapKey'])
  return { verifier: bits.slice(0, 32), wrapKey }
}

/** Neuer Datenschlüssel. Kurz exportierbar, damit er eingepackt werden kann. */
export const newDataKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])

export async function wrapDataKey(key: CryptoKey, wrapKey: CryptoKey): Promise<string> {
  return toB64(await crypto.subtle.wrapKey('raw', key, wrapKey, 'AES-KW'))
}

/** Ausgepackt ist der Schlüssel nicht mehr exportierbar: Skripte können ihn benutzen, aber nicht auslesen */
export async function unwrapDataKey(wrapped: string, wrapKey: CryptoKey, extractable = false): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey('raw', fromB64(wrapped), wrapKey, 'AES-KW', { name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt'])
}

export interface Sealed {
  iv: string
  data: string
}

export async function seal(value: unknown, key: CryptoKey): Promise<Sealed> {
  const iv = randomBytes(12)
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)))
  return { iv: toB64(iv), data: toB64(data) }
}

export async function open<T>(sealed: Sealed, key: CryptoKey): Promise<T> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(sealed.iv) }, key, fromB64(sealed.data))
  return JSON.parse(dec.decode(plain)) as T
}
