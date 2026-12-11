import Dexie from 'dexie'
import type { Home } from '../core/model'
import type { HomeRepository } from './storage'

/** Bild-IDs, auf die ein Haus verweist (heute: Grundriss-Vorlagen der Etagen) */
export function assetIdsOf(home: Home): string[] {
  const ids = new Set<string>()
  const walk = (v: unknown) => {
    if (!v || typeof v !== 'object') return
    if (Array.isArray(v)) return v.forEach(walk)
    for (const [k, x] of Object.entries(v)) {
      if (k === 'assetId' && typeof x === 'string') ids.add(x)
      else walk(x)
    }
  }
  walk(home)
  return [...ids]
}

/** Alle Häuser samt Bildern aus einem Speicher lesen */
export async function readAll(repo: HomeRepository) {
  const homes: Home[] = []
  const assets = new Map<string, Blob>()
  for (const s of await repo.list()) {
    const h = await repo.get(s.id)
    if (!h) continue
    homes.push(h)
    for (const id of assetIdsOf(h)) {
      const blob = await repo.getAsset(id)
      if (blob) assets.set(id, blob)
    }
  }
  return { homes, assets }
}

/**
 * Häuser von einem Speicher in einen anderen verschieben (z. B. Gast-Pläne ins neue Konto).
 * Bilder bekommen dabei neue IDs, die Verweise werden angepasst.
 */
export async function moveAll(from: HomeRepository, to: HomeRepository): Promise<number> {
  const { homes, assets } = await readAll(from)
  const map = new Map<string, string>()
  for (const [id, blob] of assets) map.set(id, await to.putAsset(blob))
  for (const h of homes) {
    const json = JSON.stringify(h, (k, v) => (k === 'assetId' && typeof v === 'string' ? (map.get(v) ?? v) : v))
    await to.save(JSON.parse(json) as Home)
  }
  for (const h of homes) await from.remove(h.id)
  return homes.length
}

const blobToDataUrl = (blob: Blob) =>
  blob.arrayBuffer().then((buf) => {
    const b = new Uint8Array(buf)
    let s = ''
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
    return `data:${blob.type || 'application/octet-stream'};base64,${btoa(s)}`
  })

/** Häuser mit eingebetteten Bildern für den Datenexport */
export async function exportableHomes(repo: HomeRepository) {
  const { homes, assets } = await readAll(repo)
  const images: Record<string, string> = {}
  for (const [id, blob] of assets) images[id] = await blobToDataUrl(blob)
  return { homes, images }
}

/** Ganzen Speicher samt Bildern löschen. Offene Verbindungen schließt Dexie dabei selbst. */
export async function deleteWorkspace(name: string): Promise<void> {
  await Dexie.delete(name)
}
