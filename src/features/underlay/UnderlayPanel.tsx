import { useRef, useState } from 'react'
import { setUnderlay, updateUnderlay } from '../../core/commands'
import { formatLength } from '../../core/geometry'
import type { Floor } from '../../core/model'
import { useStore } from '../../app/store'

/** Grundriss-Foto als Vorlage: laden, Maßstab setzen, ausrichten, Deckkraft. */
export function UnderlayPanel({ floor }: { floor: Floor }) {
  const dispatch = useStore((s) => s.dispatch)
  const setTool = useStore((s) => s.setTool)
  const setView = useStore((s) => s.setView)
  const loadUnderlay = useStore((s) => s.loadUnderlay)
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const u = floor.underlay

  const pick = async (file: File | undefined) => {
    if (!file) return
    setError('')
    try {
      await loadUnderlay(file)
    } catch (e) {
      console.error(e)
      setError('Das Bild konnte nicht geladen werden. Bitte ein Foto oder Bild (JPG, PNG, HEIC) wählen.')
    }
  }
  const start = (tool: 'calibrate' | 'underlay') => {
    setView('2d')
    setTool(tool)
  }

  return (
    <section className="underlay-panel">
      <h3>Grundriss-Foto</h3>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {!u ? (
        <>
          <p className="hint">Foto oder Screenshot eines Grundrisses hinterlegen, Maßstab über eine bekannte Strecke setzen und Wände darauf nachzeichnen. PDF bitte vorher als Bild speichern.</p>
          <button type="button" className="wide" onClick={() => input.current?.click()}>
            Foto oder Bild laden
          </button>
        </>
      ) : (
        <>
          <p className="hint">Bildbreite im Plan: {formatLength(u.width * u.metersPerPx)}</p>
          <div className="row">
            <button type="button" onClick={() => start('calibrate')}>
              Maßstab setzen
            </button>
            <button type="button" onClick={() => start('underlay')}>
              Verschieben
            </button>
          </div>
          <label className="field slider">
            <span>Deckkraft {Math.round(u.opacity * 100)} %</span>
            <input type="range" min={10} max={100} step={5} value={Math.round(u.opacity * 100)} onChange={(e) => dispatch(updateUnderlay(floor.id, { opacity: Number(e.target.value) / 100 }))} />
          </label>
          <div className="row">
            <button type="button" onClick={() => dispatch(updateUnderlay(floor.id, { visible: !u.visible }))}>
              {u.visible ? 'Ausblenden' : 'Einblenden'}
            </button>
            <button type="button" onClick={() => input.current?.click()}>
              Ersetzen
            </button>
            <button type="button" className="danger" onClick={() => dispatch(setUnderlay(floor.id, undefined))}>
              Entfernen
            </button>
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <h3 className="sub">Raumfoto</h3>
      <p className="hint">Kein Grundriss zur Hand? Ein normales Foto vom Raum reicht: vier Bodenecken antippen, eine Länge eingeben.</p>
      <button type="button" className="wide" onClick={() => useStore.getState().setPhotoOpen(true)}>
        Raum aus Foto vermessen
      </button>
    </section>
  )
}
