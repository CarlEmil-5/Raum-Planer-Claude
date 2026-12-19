import { create } from 'zustand'
import type { CatalogItem } from '../core/catalog'
import type { SwitchKind } from '../core/fixtures'
import { addFloor, addFurniture, deleteElement, setUnderlay, type Command, type ElementKind } from '../core/commands'
import { bounds, centroid, polygonArea } from '../core/geometry'
import { exec, redo, startHistory, undo, type History } from '../core/history'
import { createHome, newId, type Floor, type Home, type Vec2 } from '../core/model'
import { createSampleHome, isOutdatedSample, refreshSample } from '../core/sample'
import { prepareImage } from './image'
import { seedDemoDevices } from './devices'
import { demoDeviceFor } from '../core/devices'
import { createLocalRepository, createMemoryRepository, type HomeRepository, type HomeSummary } from '../infra/storage'

/** calibrate und underlay sind Hilfswerkzeuge für die Grundriss-Vorlage (aus dem Inspector gestartet) */
export type Tool = 'select' | 'wall' | 'room' | 'door' | 'window' | 'switch' | 'furniture' | 'measure' | 'calibrate' | 'underlay'
export type ViewMode = '2d' | '3d'
/** Ausschnitt der 3D-Übersicht: ganzes Haus oder aktuelle Etage */
export type Scope3d = 'house' | 'floor'
/** Darstellung in 3D: moderne Materialien oder schlichtes Ton-Modell */
export type Look3d = 'modern' | 'clay'

export interface Selection {
  kind: ElementKind
  id: string
}

interface State {
  repo: HomeRepository
  /** 'memory', wenn der Browser keine dauerhafte Speicherung erlaubt */
  storage: 'local' | 'memory'
  homes: HomeSummary[]
  history: History | null
  floorId: string | null
  tool: Tool
  selection: Selection | null
  saveState: 'saved' | 'saving' | 'error'
  view: ViewMode
  scope3d: Scope3d
  lowWalls: boolean
  look3d: Look3d
  /** Raum, in dem man gerade im Rundgang steht (null = Übersicht) */
  walkRoomId: string | null
  init: () => Promise<void>
  openHome: (id: string) => Promise<void>
  newHome: (name: string) => Promise<void>
  newSampleHome: () => Promise<void>
  removeHome: (id: string) => Promise<void>
  dispatch: (cmd: Command) => void
  undo: () => void
  redo: () => void
  setTool: (t: Tool) => void
  select: (s: Selection | null) => void
  setFloor: (id: string) => void
  addFloor: () => void
  deleteSelection: () => void
  placeItem: (item: CatalogItem) => void
  setView: (v: ViewMode) => void
  setScope3d: (s: Scope3d) => void
  toggleLowWalls: () => void
  setLook3d: (l: Look3d) => void
  /** Rundgang in einem Raum starten (wechselt in die 3D-Ansicht) */
  enterRoom: (roomId: string) => void
  leaveWalk: () => void
  /** Grundriss-Foto als Vorlage der aktuellen Etage hinterlegen */
  loadUnderlay: (file: Blob) => Promise<void>
  /** Welche Art das Schalter-Werkzeug setzt */
  switchKind: SwitchKind
  setSwitchKind: (k: SwitchKind) => void
  /** Dialog „Raum aus Foto vermessen“ */
  photoOpen: boolean
  setPhotoOpen: (open: boolean) => void
  /** Optionen eines Geräts (Name, Timer, Zeitplan), geöffnet per Doppeltippen oder langem Drücken */
  deviceSheet: { floorId: string; id: string } | null
  openDeviceSheet: (floorId: string, id: string) => void
  closeDeviceSheet: () => void
  /** Hauszentrale: alle Geräte des Hauses auf einen Blick */
  hubOpen: boolean
  setHubOpen: (open: boolean) => void
  /** Anderen Speicher verwenden (je Konto eigener Speicher). Speichert offene Änderungen vorher. */
  switchWorkspace: (repo: HomeRepository) => Promise<void>
}

const LAST_HOME_KEY = 'raumplaner.lastHome'
const VIEW_KEY = 'raumplaner.view'
let saveTimer: ReturnType<typeof setTimeout> | undefined
let sheetFromHub = false

const readPref = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const v = localStorage.getItem(key) as T | null
    return v && allowed.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}
const writePref = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ohne localStorage geht es auch */
  }
}

/** Sinnvoller Platz für ein neues Möbel: Mitte des ausgewählten Raums, sonst des größten Raums, sonst der Etage. */
export function placementPoint(floor: Floor, selection: Selection | null): Vec2 {
  if (selection?.kind === 'room') {
    const r = floor.rooms.find((x) => x.id === selection.id)
    if (r) return centroid(r.polygon)
  }
  // Sonst im größten Innenraum (Garten und Terrasse nur, wenn es nichts anderes gibt), damit nichts mitten in einer Wand landet
  const largest = [...floor.rooms].sort((a, b) => Number(Boolean(a.outdoor)) - Number(Boolean(b.outdoor)) || polygonArea(b.polygon) - polygonArea(a.polygon))[0]
  if (largest) return centroid(largest.polygon)
  const b = bounds(floor.walls.flatMap((w) => [w.a, w.b]))
  if (!b) return { x: 2, y: 2 }
  return { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2 }
}

export const useStore = create<State>((set, get) => {
  const persist = () => {
    clearTimeout(saveTimer)
    set({ saveState: 'saving' })
    saveTimer = setTimeout(async () => {
      const h = get().history?.present
      if (!h) return
      try {
        await get().repo.save(h)
        set({ saveState: 'saved', homes: await get().repo.list() })
      } catch (e) {
        console.error('Speichern fehlgeschlagen', e)
        set({ saveState: 'error' })
      }
    }, 400)
  }
  const setHistory = (history: History) => {
    set({ history })
    persist()
  }
  const show = (home: Home) => {
    // Beispielwohnung: Demo-Licht und Rollläden in einem lebendigen Anfangszustand
    if (home.template?.id === 'sample' || home.name === 'Beispielwohnung') seedDemoDevices(home)
    set({ history: startHistory(home), floorId: home.floors[0].id, selection: null, tool: 'select', walkRoomId: null, deviceSheet: null, hubOpen: false })
    writePref(LAST_HOME_KEY, home.id)
  }
  const saveAndShow = async (home: Home) => {
    await get().repo.save(home)
    set({ homes: await get().repo.list() })
    show(home)
  }

  return {
    repo: createLocalRepository(),
    storage: 'local',
    homes: [],
    history: null,
    floorId: null,
    tool: 'select',
    selection: null,
    saveState: 'saved',
    view: readPref<ViewMode>(VIEW_KEY, ['2d', '3d'], '2d'),
    scope3d: 'floor',
    lowWalls: false,
    look3d: readPref<Look3d>('raumplaner.look3d', ['modern', 'clay'], 'modern'),
    walkRoomId: null,
    photoOpen: false,
    switchKind: 'switch',
    deviceSheet: null,
    // Aus der Hauszentrale geöffnet: nach dem Schließen geht es dorthin zurück
    openDeviceSheet: (floorId, id) => {
      sheetFromHub = get().hubOpen
      set({ deviceSheet: { floorId, id }, hubOpen: false })
    },
    closeDeviceSheet: () => set({ deviceSheet: null, hubOpen: sheetFromHub }),
    hubOpen: false,
    setHubOpen: (hubOpen) => {
      sheetFromHub = false
      set({ hubOpen, deviceSheet: hubOpen ? null : get().deviceSheet })
    },
    setSwitchKind: (switchKind) => set({ switchKind }),
    setPhotoOpen: (photoOpen) => set({ photoOpen, view: photoOpen ? '2d' : get().view }),

    async switchWorkspace(repo) {
      if (saveTimer) {
        clearTimeout(saveTimer)
        saveTimer = undefined
        const h = get().history?.present
        if (h) await get().repo.save(h).catch((e) => console.error('Speichern fehlgeschlagen', e))
      }
      set({ repo, storage: 'local', homes: [], history: null, floorId: null, selection: null, walkRoomId: null, tool: 'select', saveState: 'saved', deviceSheet: null, hubOpen: false })
    },

    async init() {
      let homes: HomeSummary[]
      try {
        homes = await get().repo.list()
      } catch (e) {
        // IndexedDB nicht verfügbar: weiterarbeiten, aber ehrlich anzeigen, dass nichts dauerhaft gespeichert wird
        console.warn('Lokale Speicherung nicht verfügbar, nutze Arbeitsspeicher', e)
        set({ repo: createMemoryRepository(), storage: 'memory' })
        homes = []
      }
      set({ homes })
      let last: string | null = null
      try {
        last = localStorage.getItem(LAST_HOME_KEY)
      } catch {
        last = null
      }
      const target = homes.find((h) => h.id === last) ?? homes[0]
      if (target) await get().openHome(target.id)
    },
    async openHome(id) {
      let home = await get().repo.get(id)
      if (!home) return
      // Ältere Beispielwohnung: auf die aktuelle Vorlage bringen, damit alle neuen Funktionen darin zu sehen sind
      if (isOutdatedSample(home)) {
        home = refreshSample(home)
        await get().repo.save(home)
        set({ homes: await get().repo.list() })
      }
      show(home)
    },
    newHome: (name) => saveAndShow(createHome(name)),
    newSampleHome: () => saveAndShow(createSampleHome()),
    async removeHome(id) {
      await get().repo.remove(id)
      const homes = await get().repo.list()
      set({ homes })
      if (get().history?.present.id === id) {
        set({ history: null, floorId: null, selection: null })
        if (homes[0]) await get().openHome(homes[0].id)
      }
    },
    dispatch(cmd) {
      const h = get().history
      if (h) setHistory(exec(h, cmd))
    },
    undo() {
      const h = get().history
      if (h) {
        set({ selection: null })
        setHistory(undo(h))
      }
    },
    redo() {
      const h = get().history
      if (h) setHistory(redo(h))
    },
    setTool: (tool) => set({ tool, selection: tool === 'furniture' ? get().selection : null }),
    select: (selection) => set({ selection }),
    setFloor: (floorId) => set({ floorId, selection: null, walkRoomId: null }),
    addFloor() {
      const h = get().history
      if (!h) return
      const top = Math.max(...h.present.floors.map((f) => f.level))
      const level = top + 1
      get().dispatch(addFloor(`${level}. Obergeschoss`, level))
      const added = get().history?.present.floors.find((f) => f.level === level)
      if (added) set({ floorId: added.id, selection: null })
    },
    deleteSelection() {
      const { selection, floorId } = get()
      if (!selection || !floorId) return
      get().dispatch(deleteElement(floorId, selection.kind, selection.id))
      set({ selection: null })
    },
    placeItem(item) {
      const { history, floorId, selection } = get()
      const floor = history?.present.floors.find((f) => f.id === floorId)
      if (!floor) return
      const id = newId()
      const position = placementPoint(floor, selection)
      // Fernseher kommen gleich als steuerbares (Demo-)Gerät
      get().dispatch(addFurniture(floor.id, { name: item.name, shape: item.shape, size: { ...item.size }, position, rotation: 0, note: '', ...(demoDeviceFor(item.shape, id) ? { device: demoDeviceFor(item.shape, id) } : {}) }, id))
      set({ selection: { kind: 'furniture', id }, tool: 'select' })
    },
    setView(view) {
      set({ view, walkRoomId: view === '2d' ? null : get().walkRoomId })
      writePref(VIEW_KEY, view)
    },
    setScope3d: (scope3d) => set({ scope3d }),
    toggleLowWalls: () => set({ lowWalls: !get().lowWalls }),
    setLook3d(look3d) {
      set({ look3d })
      writePref('raumplaner.look3d', look3d)
    },
    enterRoom: (walkRoomId) => set({ walkRoomId, view: '3d', selection: null }),
    leaveWalk: () => set({ walkRoomId: null }),
    async loadUnderlay(file) {
      const floorId = get().floorId
      if (!floorId) return
      const { blob, width, height } = await prepareImage(file)
      const assetId = await get().repo.putAsset(blob)
      // Erste Annahme: Bild ist 12 m breit. Der echte Maßstab kommt über „Maßstab setzen“.
      get().dispatch(setUnderlay(floorId, { assetId, origin: { x: 0, y: 0 }, metersPerPx: 12 / width, width, height, opacity: 0.6, visible: true }))
      set({ tool: 'calibrate', selection: null, view: '2d' })
    },
  }
})

export const useHome = () => useStore((s) => s.history?.present ?? null)
export const useFloor = () => useStore((s) => s.history?.present.floors.find((f) => f.id === s.floorId) ?? null)
