import { useEffect, useState } from 'react'
import { PlanEditor } from '../features/plan-editor/PlanEditor'
import { Inspector } from './Inspector'
import { useFloor, useHome, useStore, type Tool } from './store'

const TOOLS: { id: Tool; label: string; key: string; hint: string }[] = [
  { id: 'select', label: 'Auswählen', key: 'V', hint: 'Klicken wählt aus, Ziehen auf freier Fläche verschiebt den Plan.' },
  { id: 'wall', label: 'Wand', key: 'W', hint: 'Klicken setzt Punkte. Doppelklick oder Esc beendet. Alt hebt den 45°-Fang auf.' },
  { id: 'room', label: 'Raum', key: 'R', hint: 'Ecken anklicken, ersten Punkt erneut klicken, Enter oder Doppelklick schließt.' },
]

export function App() {
  const init = useStore((s) => s.init)
  const homes = useStore((s) => s.homes)
  const home = useHome()
  const floor = useFloor()
  const s = useStore()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    init().finally(() => setReady(true))
  }, [init])

  // Tastenkürzel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) s.redo()
        else s.undo()
        return
      }
      if (mod) return
      if (e.key === 'Delete' || e.key === 'Backspace') s.deleteSelection()
      const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase())
      if (t) s.setTool(t.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [s])

  if (!ready) return <div className="loading">Lade Daten…</div>

  if (!home || !floor) {
    return (
      <main className="empty">
        <h1>Raumplaner</h1>
        <p>Lege dein erstes Haus oder deine Wohnung an und zeichne den Grundriss.</p>
        <button type="button" className="primary" onClick={() => s.newHome('Mein Zuhause')}>
          Neues Zuhause anlegen
        </button>
      </main>
    )
  }

  const active = TOOLS.find((t) => t.id === s.tool)!
  return (
    <div className="shell">
      <header className="top">
        <select aria-label="Zuhause wählen" value={home.id} onChange={(e) => (e.target.value === '__new' ? s.newHome(`Zuhause ${homes.length + 1}`) : s.openHome(e.target.value))}>
          {homes.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
          <option value="__new">+ Neues Zuhause</option>
        </select>
        <nav className="floors" aria-label="Etagen">
          {home.floors.map((f) => (
            <button key={f.id} type="button" className={f.id === floor.id ? 'on' : ''} onClick={() => s.setFloor(f.id)}>
              {f.name}
            </button>
          ))}
          <button type="button" onClick={s.addFloor} aria-label="Etage hinzufügen">
            + Etage
          </button>
        </nav>
        <span className={`save ${s.saveState}`}>{s.saveState === 'saved' ? 'Gespeichert' : s.saveState === 'saving' ? 'Speichert…' : 'Speichern fehlgeschlagen'}</span>
      </header>

      <div className="tools" role="toolbar" aria-label="Werkzeuge">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" className={s.tool === t.id ? 'on' : ''} onClick={() => s.setTool(t.id)} title={`${t.label} (${t.key})`}>
            {t.label}
          </button>
        ))}
        <span className="sep" />
        <button type="button" onClick={s.undo} disabled={!s.history?.past.length} title="Rückgängig (Cmd+Z)">
          Rückgängig
        </button>
        <button type="button" onClick={s.redo} disabled={!s.history?.future.length} title="Wiederholen (Cmd+Shift+Z)">
          Wiederholen
        </button>
        <p className="hint">{active.hint}</p>
      </div>

      <PlanEditor floor={floor} />
      <Inspector floor={floor} />
    </div>
  )
}
