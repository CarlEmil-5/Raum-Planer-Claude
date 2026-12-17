import { lazy, Suspense, useEffect, useState } from 'react'
import { updateFurniture } from '../core/commands'
import { PlanEditor } from '../features/plan-editor/PlanEditor'
import { ExportMenu } from '../features/export/ExportMenu'
import { Library } from '../features/library/Library'
import { RoomFromPhoto } from '../features/photo-measure/RoomFromPhoto'
import { AccountButton } from '../features/account/AccountButton'
import { DeviceSheet } from '../features/devices/DeviceSheet'
import { AlarmBanner } from '../features/devices/AlarmBanner'
import { HomeHub } from '../features/devices/HomeHub'
import { useAutomation } from './automation'
import { useHomeAssistant } from './homeAssistant'
import { HeroArt } from './HeroArt'
import { Icon } from './icons'
import { Inspector } from './Inspector'
import { useFloor, useHome, useStore, type Tool } from './store'

// Die 3D-Ansicht wird erst geladen, wenn sie gebraucht wird (kleinerer Start auf dem iPhone)
const View3D = lazy(() => import('../features/view-3d/View3D'))

const TOOLS: { id: Tool; label: string; key: string; hint: string; draws?: boolean }[] = [
  { id: 'select', label: 'Auswählen', key: 'V', hint: 'Antippen wählt aus. Möbel, Türen und Ecken lassen sich ziehen. Freie Fläche ziehen verschiebt den Plan.' },
  { id: 'wall', label: 'Wand', key: 'W', hint: 'Punkte setzen. Zweimal auf denselben Punkt oder „Fertig“ beendet die Kette. Alt hebt den 45°-Fang auf.', draws: true },
  { id: 'room', label: 'Raum', key: 'R', hint: 'Ecken antippen, ersten Punkt erneut antippen oder „Raum schließen“.', draws: true },
  { id: 'door', label: 'Tür', key: 'T', hint: 'Auf eine Wand tippen setzt eine Tür (88,5 × 201 cm).', draws: true },
  { id: 'window', label: 'Fenster', key: 'F', hint: 'Auf eine Wand tippen setzt ein Fenster (101 × 126 cm, Brüstung 90 cm).', draws: true },
  { id: 'switch', label: 'Schalter', key: 'S', hint: 'Auf eine Wand tippen setzt Lichtschalter, Rollladenschalter, Steckdose oder Hauspanel auf der Raumseite. Später schaltet Antippen, Doppeltippen öffnet die Optionen.', draws: true },
  { id: 'furniture', label: 'Möbel', key: 'M', hint: 'Möbel aus der Bibliothek wählen.' },
  { id: 'measure', label: 'Messen', key: 'L', hint: 'Punkte antippen misst Strecken und addiert sie. Fängt an Wandoberflächen, Ecken und Möbelkanten, Alt misst frei. Esc beginnt neu.', draws: true },
]

function SaveBadge() {
  const state = useStore((s) => s.saveState)
  const storage = useStore((s) => s.storage)
  if (storage === 'memory') return <span className="save warn" title="Dieser Browser erlaubt keine dauerhafte Speicherung. Änderungen gehen beim Neuladen verloren.">Nur Vorschau, nicht gespeichert</span>
  return <span className={`save ${state}`}>{state === 'saved' ? 'Gespeichert' : state === 'saving' ? 'Speichert…' : 'Speichern fehlgeschlagen'}</span>
}

export function App() {
  const init = useStore((s) => s.init)
  const homes = useStore((s) => s.homes)
  const home = useHome()
  const floor = useFloor()
  const s = useStore()
  const [ready, setReady] = useState(false)
  // Timer und Zeitpläne der Geräte laufen, solange die App offen ist
  useAutomation(home)
  // Echte Geräte: nach der Anmeldung am Konto automatisch mit Home Assistant verbinden
  useHomeAssistant()

  useEffect(() => {
    init().finally(() => setReady(true))
  }, [init])

  function chooseTool(id: Tool) {
    s.setTool(id)
    // Zeichnen geht im Plan; die 3D-Ansicht wechselt dafür automatisch
    if (TOOLS.find((t) => t.id === id)?.draws && s.view === '3d') s.setView('2d')
  }

  // Tastenkürzel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return
      // Offene Hauszentrale oder Optionen: keine Werkzeugkürzel dahinter
      if (useStore.getState().hubOpen || useStore.getState().deviceSheet) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) s.redo()
        else s.undo()
        return
      }
      if (mod) return
      // Im Rundgang gehören Buchstaben und Pfeile dem Laufen (W A S D), nicht den Werkzeugen
      if (useStore.getState().walkRoomId && useStore.getState().view === '3d') return
      if (e.key === 'Delete' || e.key === 'Backspace') s.deleteSelection()
      // Pfeiltasten verschieben das gewählte Möbel um 1 cm, mit Umschalt um 10 cm
      if (s.selection?.kind === 'furniture' && floor && e.key.startsWith('Arrow')) {
        const f = floor.furniture.find((x) => x.id === s.selection!.id)
        if (!f) return
        e.preventDefault()
        const step = e.shiftKey ? 0.1 : 0.01
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        s.dispatch(updateFurniture(floor.id, f.id, { position: { x: f.position.x + dx, y: f.position.y + dy } }))
        return
      }
      const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase())
      if (t) chooseTool(t.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!ready) return <div className="loading">Lade Daten…</div>

  if (!home || !floor) {
    return (
      <main className="empty">
        <div className="empty-account">
          <AccountButton />
        </div>
        <div className="hero-art">
          <HeroArt />
        </div>
        <h1>Dein Zuhause, maßgenau in 2D und 3D</h1>
        <p>Grundriss zeichnen, Türen, Fenster und Möbel einplanen und alles als Ton-Modell von allen Seiten ansehen. Licht, Rollläden, Heizung, Klimaanlage und Fernseher steuerst du direkt im Plan und in 3D.</p>
        <div className="row center">
          <button type="button" className="primary" onClick={() => s.newSampleHome()}>
            Beispielwohnung ansehen
          </button>
          <button type="button" onClick={() => s.newHome('Mein Zuhause')}>
            Leeren Grundriss anlegen
          </button>
        </div>
        {s.storage === 'memory' && <p className="note">Hinweis: In dieser Vorschau wird nichts dauerhaft gespeichert.</p>}
      </main>
    )
  }

  const active = TOOLS.find((t) => t.id === s.tool)
  const is3d = s.view === '3d'

  return (
    <div className={`shell ${is3d ? 'is-3d' : 'is-2d'}`}>
      <header className="top">
        <div className="brand" aria-hidden="true">
          <Icon name="house" size={22} />
        </div>
        <select
          className="home-select"
          aria-label="Zuhause wählen"
          value={home.id}
          onChange={(e) => {
            const v = e.target.value
            if (v === '__new') s.newHome(`Zuhause ${homes.length + 1}`)
            else if (v === '__sample') s.newSampleHome()
            else s.openHome(v)
          }}
        >
          {homes.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
          <option value="__new">+ Neues Zuhause</option>
          <option value="__sample">+ Beispielwohnung</option>
        </select>

        <div className="seg view-toggle" role="group" aria-label="Ansicht">
          <button type="button" className={!is3d ? 'on' : ''} onClick={() => s.setView('2d')}>
            <Icon name="plan" size={18} /> <span>Plan</span>
          </button>
          <button type="button" className={is3d ? 'on' : ''} onClick={() => s.setView('3d')}>
            <Icon name="cube" size={18} /> <span>3D</span>
          </button>
        </div>

        <div className="top-actions">
          <button type="button" className="icon-btn" onClick={s.undo} disabled={!s.history?.past.length} title="Rückgängig (Cmd+Z)" aria-label="Rückgängig">
            <Icon name="undo" />
          </button>
          <button type="button" className="icon-btn" onClick={s.redo} disabled={!s.history?.future.length} title="Wiederholen (Cmd+Umschalt+Z)" aria-label="Wiederholen">
            <Icon name="redo" />
          </button>
          <ExportMenu home={home} floor={floor} />
          <SaveBadge />
          <AccountButton />
        </div>
      </header>

      <nav className="floors" aria-label="Etagen">
        {home.floors.map((f) => (
          <button key={f.id} type="button" className={f.id === floor.id ? 'pill on' : 'pill'} onClick={() => s.setFloor(f.id)}>
            {f.name}
          </button>
        ))}
        <button type="button" className="pill add" onClick={s.addFloor} aria-label="Etage hinzufügen">
          <Icon name="plus" size={16} /> Etage
        </button>
      </nav>

      <nav className="rail" role="toolbar" aria-label="Werkzeuge">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" className={s.tool === t.id ? 'tool on' : 'tool'} onClick={() => chooseTool(t.id)} title={`${t.label} (${t.key})`} aria-pressed={s.tool === t.id}>
            <Icon name={t.id} size={22} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <main className="stage">
        {is3d ? (
          <Suspense fallback={<div className="loading">3D-Ansicht wird geladen…</div>}>
            <View3D home={home} floorId={floor.id} />
          </Suspense>
        ) : (
          <>
            <PlanEditor key={floor.id} floor={floor} />
            {active && <p className="tip">{active.hint}</p>}
          </>
        )}
        <button type="button" className="hub-fab" onClick={() => s.setHubOpen(true)} title="Hauszentrale: alle Geräte steuern" aria-label="Hauszentrale öffnen">
          <Icon name="hub" size={20} />
          <span>Hauszentrale</span>
        </button>
      </main>

      <AlarmBanner />
      <HomeHub />
      <DeviceSheet />

      {s.photoOpen && <RoomFromPhoto floor={floor} onClose={() => s.setPhotoOpen(false)} />}

      <aside key={s.tool === 'furniture' ? 'library' : (s.selection?.id ?? 'floor')} className={s.selection || s.tool === 'furniture' ? 'side open' : 'side'}>{s.tool === 'furniture' ? <Library /> : <Inspector floor={floor} />}</aside>
    </div>
  )
}
