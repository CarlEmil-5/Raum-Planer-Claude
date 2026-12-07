import { useEffect, useState } from 'react'
import { useStore } from './store'

/** Lädt ein gespeichertes Bild und liefert eine Objekt-URL dafür (wird beim Wechsel wieder freigegeben). */
export function useAssetUrl(assetId: string | undefined): string | null {
  const repo = useStore((s) => s.repo)
  const [entry, setEntry] = useState<{ id: string; url: string } | null>(null)
  useEffect(() => {
    if (!assetId) return
    let url: string | null = null
    let alive = true
    repo.getAsset(assetId).then((blob) => {
      if (!alive || !blob) return
      url = URL.createObjectURL(blob)
      setEntry({ id: assetId, url })
    })
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [assetId, repo])
  return entry && entry.id === assetId ? entry.url : null
}
