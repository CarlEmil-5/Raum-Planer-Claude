import { DEFAULTS, createFloor, newId, type Floor, type Home, type Vec2, type Wall } from './model'
import { setLength } from './geometry'

/**
 * Jede Änderung am Haus ist ein Befehl: eine reine Funktion Home → Home mit einer Beschreibung.
 * Das liefert Rückgängig/Wiederholen, einen Änderungsverlauf und später sauberen Sync.
 */
export interface Command {
  label: string
  run: (home: Home) => Home
}

export type ElementKind = 'wall' | 'room' | 'opening' | 'furniture' | 'fixture'

function updateFloor(home: Home, floorId: string, fn: (f: Floor) => Floor): Home {
  return { ...home, floors: home.floors.map((f) => (f.id === floorId ? fn(f) : f)) }
}

export const addWall = (floorId: string, a: Vec2, b: Vec2, id = newId()): Command => ({
  label: 'Wand zeichnen',
  run: (h) =>
    updateFloor(h, floorId, (f) => ({
      ...f,
      walls: [...f.walls, { id, a, b, thickness: DEFAULTS.wallThickness, height: DEFAULTS.wallHeight }],
    })),
})

export const updateWall = (floorId: string, wallId: string, patch: Partial<Omit<Wall, 'id'>>): Command => ({
  label: 'Wand ändern',
  run: (h) =>
    updateFloor(h, floorId, (f) => ({
      ...f,
      walls: f.walls.map((w) => (w.id === wallId ? { ...w, ...patch } : w)),
    })),
})

/**
 * Setzt die exakte Länge einer Wand (Nachmessen). Punkt b wird verschoben.
 * Andere Wände, die genau an b anschließen, wandern mit, damit der Grundriss geschlossen bleibt.
 */
export const setWallLength = (floorId: string, wallId: string, length: number): Command => ({
  label: 'Wandlänge setzen',
  run: (h) =>
    updateFloor(h, floorId, (f) => {
      const wall = f.walls.find((w) => w.id === wallId)
      if (!wall || length <= 0) return f
      const oldB = wall.b
      const newB = setLength(wall.a, wall.b, length)
      const same = (p: Vec2) => Math.abs(p.x - oldB.x) < 1e-9 && Math.abs(p.y - oldB.y) < 1e-9
      return {
        ...f,
        walls: f.walls.map((w) => {
          if (w.id === wallId) return { ...w, b: newB }
          return { ...w, a: same(w.a) ? newB : w.a, b: same(w.b) ? newB : w.b }
        }),
      }
    }),
})

export const addRoom = (floorId: string, name: string, polygon: Vec2[], id = newId()): Command => ({
  label: 'Raum anlegen',
  run: (h) => updateFloor(h, floorId, (f) => ({ ...f, rooms: [...f.rooms, { id, name, polygon }] })),
})

export const renameRoom = (floorId: string, roomId: string, name: string): Command => ({
  label: 'Raum umbenennen',
  run: (h) =>
    updateFloor(h, floorId, (f) => ({ ...f, rooms: f.rooms.map((r) => (r.id === roomId ? { ...r, name } : r)) })),
})

export const deleteElement = (floorId: string, kind: ElementKind, id: string): Command => ({
  label: 'Element löschen',
  run: (h) =>
    updateFloor(h, floorId, (f) => {
      switch (kind) {
        case 'wall':
          // Öffnungen in der Wand verschwinden mit
          return { ...f, walls: f.walls.filter((w) => w.id !== id), openings: f.openings.filter((o) => o.wallId !== id) }
        case 'room':
          return { ...f, rooms: f.rooms.filter((r) => r.id !== id) }
        case 'opening':
          return { ...f, openings: f.openings.filter((o) => o.id !== id) }
        case 'furniture':
          return { ...f, furniture: f.furniture.filter((x) => x.id !== id) }
        case 'fixture':
          return { ...f, fixtures: f.fixtures.filter((x) => x.id !== id) }
      }
    }),
})

export const addFloor = (name: string, level: number, floor = createFloor(name, level)): Command => ({
  label: 'Etage hinzufügen',
  run: (h) => ({ ...h, floors: [...h.floors, floor].sort((a, b) => a.level - b.level) }),
})

export const renameHome = (name: string): Command => ({
  label: 'Haus umbenennen',
  run: (h) => ({ ...h, name }),
})

/** Führt einen Befehl aus und pflegt Revision und Zeitstempel. */
export function apply(home: Home, cmd: Command, now = new Date()): Home {
  const next = cmd.run(home)
  if (next === home) return home
  return { ...next, revision: home.revision + 1, updatedAt: now.toISOString() }
}
