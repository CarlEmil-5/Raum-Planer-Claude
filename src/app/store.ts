import { create } from 'zustand'
import { addFloor, deleteElement, type Command, type ElementKind } from '../core/commands'
import { exec, redo, startHistory, undo, type History } from '../core/history'
import { createHome, type Home } from '../core/model'
import { createLocalRepository, type HomeRepository, type HomeSummary } from '../infra/storage'

export type Tool = 'select' | 'wall' | 'room'
export interface Selection {
  kind: ElementKind
  id: string
}

interface State {
  repo: HomeRepository
  homes: HomeSummary[]
  history: History | null
  floorId: string | null
  tool: Tool
  selection: Selection | null
  saveState: 'saved' | 'saving' | 'error'
  init: () => Promise<void>
  openHome: (id: string) => Promise<void>
  newHome: (name: string) => Promise<void>
  removeHome: (id: string) => Promise<void>
  dispatch: (cmd: Command) => void
  undo: () => void
  redo: () => void
  setTool: (t: Tool) => void
  select: (s: Selection | null) => void
  setFloor: (id: string) => void
  addFloor: () => void
  deleteSelection: () => void
}

const LAST_HOME_KEY = 'raumplaner.lastHome'
let saveTimer: ReturnType<typeof setTimeout> | undefined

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
  const remember = (id: string) => {
    try {
      localStorage.setItem(LAST_HOME_KEY, id)
    } catch {
      /* ohne localStorage geht es auch */
    }
  }
  const show = (home: Home) => {
    set({ history: startHistory(home), floorId: home.floors[0].id, selection: null, tool: 'select' })
    remember(home.id)
  }

  return {
    repo: createLocalRepository(),
    homes: [],
    history: null,
    floorId: null,
    tool: 'select',
    selection: null,
    saveState: 'saved',

    async init() {
      const homes = await get().repo.list()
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
      const home = await get().repo.get(id)
      if (home) show(home)
    },
    async newHome(name) {
      const home = createHome(name)
      await get().repo.save(home)
      set({ homes: await get().repo.list() })
      show(home)
    },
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
    setTool: (tool) => set({ tool, selection: null }),
    select: (selection) => set({ selection }),
    setFloor: (floorId) => set({ floorId, selection: null }),
    addFloor() {
      const h = get().history
      if (!h) return
      const top = Math.max(...h.present.floors.map((f) => f.level))
      const level = top + 1
      get().dispatch(addFloor(`${level}. Obergeschoss`, level))
      const added = get().history?.present.floors.find((f) => f.level === level)
      if (added) set({ floorId: added.id })
    },
    deleteSelection() {
      const { selection, floorId } = get()
      if (!selection || !floorId) return
      get().dispatch(deleteElement(floorId, selection.kind, selection.id))
      set({ selection: null })
    },
  }
})

export const useHome = () => useStore((s) => s.history?.present ?? null)
export const useFloor = () =>
  useStore((s) => s.history?.present.floors.find((f) => f.id === s.floorId) ?? null)
