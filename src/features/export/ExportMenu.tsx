import { useEffect, useRef, useState } from 'react'
import { planSheet, SHEET } from '../../core/planSvg'
import type { Floor, Home } from '../../core/model'
import { Icon } from '../../app/icons'

const fileName = (home: Home, floor: Floor, ext: string) => `${home.name} - ${floor.name}`.replace(/[\\/:*?"<>|]+/g, '').trim() + `.${ext}`

/** Datei herunterladen oder auf Touch-Geräten über das Teilen-Menü weitergeben (iPhone: „In Dateien sichern“, AirDrop, Mail) */
async function deliver(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type })
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  if (coarse && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

async function svgToPng(svg: string, scale = 2): Promise<Blob> {
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await img.decode()
  const c = document.createElement('canvas')
  c.width = SHEET.width * scale
  c.height = SHEET.height * scale
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG fehlgeschlagen'))), 'image/png'))
}

function printSvg(svg: string, title: string): boolean {
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.write(
    `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${title.replace(/</g, '&lt;')}</title>` +
      '<style>@page{size:A4 landscape;margin:0}html,body{margin:0;background:#fff}svg{display:block;width:100vw;height:auto}</style></head><body>' +
      svg +
      '</body></html>',
  )
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 350)
  return true
}

/** Grundriss als Bild, SVG oder PDF (über Drucken) ausgeben */
export function ExportMenu({ home, floor }: { home: Home; floor: Floor }) {
  const [open, setOpen] = useState(false)
  const [furniture, setFurniture] = useState(true)
  const [dims, setDims] = useState(true)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  const sheet = () =>
    planSheet(floor, {
      title: home.name,
      subtitle: new Date().toLocaleDateString('de-DE'),
      showFurniture: furniture,
      showDimensions: dims,
    })

  const run = async (kind: 'png' | 'svg' | 'pdf') => {
    setBusy(true)
    setNote('')
    try {
      const { svg } = sheet()
      if (kind === 'png') await deliver(await svgToPng(svg), fileName(home, floor, 'png'))
      else if (kind === 'svg') await deliver(new Blob([svg], { type: 'image/svg+xml' }), fileName(home, floor, 'svg'))
      else if (!printSvg(svg, fileName(home, floor, 'pdf'))) {
        setNote('Das Druckfenster wurde blockiert. Stattdessen als SVG gespeichert.')
        await deliver(new Blob([svg], { type: 'image/svg+xml' }), fileName(home, floor, 'svg'))
      }
      if (kind !== 'pdf') setOpen(false)
    } catch {
      setNote('Export fehlgeschlagen. Bitte erneut versuchen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="export" ref={box}>
      <button type="button" className="icon-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog" title="Grundriss exportieren" aria-label="Grundriss exportieren">
        <Icon name="share" />
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label="Grundriss exportieren">
          <h3>{floor.name} exportieren</h3>
          <p className="hint">Druckfertiger Plan auf A4 quer mit Maßstab, Raumnamen und Flächen.</p>
          <label className="check">
            <input type="checkbox" checked={furniture} onChange={(e) => setFurniture(e.target.checked)} /> Möbel zeigen
          </label>
          <label className="check">
            <input type="checkbox" checked={dims} onChange={(e) => setDims(e.target.checked)} /> Wandmaße zeigen
          </label>
          <div className="export-actions">
            <button type="button" className="primary" disabled={busy} onClick={() => run('pdf')}>
              Drucken oder als PDF sichern
            </button>
            <button type="button" disabled={busy} onClick={() => run('png')}>
              Bild (PNG)
            </button>
            <button type="button" disabled={busy} onClick={() => run('svg')}>
              Vektor (SVG)
            </button>
          </div>
          {note && <p className="hint">{note}</p>}
        </div>
      )}
    </div>
  )
}
