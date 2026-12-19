import { DEFAULTS, createFloor, newId, type Automation, type Fixture, type Floor, type Furniture, type Home, type Opening, type Room, type Underlay, type Vec2, type Wall } from './model'
import { dist, samePoint, setLength } from './geometry'

/**
 * Jede Änderung am Haus ist ein Befehl: eine reine Funktion Home → Home mit einer Beschreibung.
 * Das liefert Rückgängig/Wiederholen, einen Änderungsverlauf und später sauberen Sync.
 */
export interface Command {
  label: string
  run: (home: Home) => Home
}

export type ElementKind = 'wall' | 'room' | 'opening' | 'furniture' | 'fixture'

/** Ändert eine Etage. Bleibt sie unverändert, kommt dasselbe Haus zurück (kein leerer Verlaufsschritt). */
function updateFloor(home: Home, floorId: string, fn: (f: Floor) => Floor): Home {
  let changed = false
  const floors = home.floors.map((f) => {
    if (f.id !== floorId) return f
    const next = fn(f)
    if (next !== f) changed = true
    return next
  })
  return changed ? { ...home, floors } : home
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
 * Verschiebt einen Eckpunkt. Alle Wandenden und Raumecken, die genau dort liegen, wandern mit,
 * damit Grundriss und Räume zusammenbleiben. Öffnungen behalten ihren Abstand vom Wandanfang
 * und werden auf die neue Wandlänge begrenzt.
 */
export function moveVertexInFloor(f: Floor, from: Vec2, to: Vec2): Floor {
  if (samePoint(from, to, 1e-12)) return f
  const mv = (p: Vec2) => (samePoint(p, from) ? to : p)
  const walls = f.walls.map((w) => ({ ...w, a: mv(w.a), b: mv(w.b) }))
  const lengths = new Map(walls.map((w) => [w.id, dist(w.a, w.b)]))
  return {
    ...f,
    walls,
    rooms: f.rooms.map((r) => ({ ...r, polygon: r.polygon.map(mv) })),
    openings: f.openings.map((o) => clampOpening(o, lengths.get(o.wallId) ?? 0)),
  }
}

/** Hält eine Öffnung innerhalb ihrer Wand. */
export function clampOpening(o: Opening, wallLength: number): Opening {
  const width = Math.min(o.width, wallLength)
  const offset = Math.min(Math.max(o.offset, width / 2), wallLength - width / 2)
  return width === o.width && offset === o.offset ? o : { ...o, width, offset }
}

export const moveVertex = (floorId: string, from: Vec2, to: Vec2): Command => ({
  label: 'Ecke verschieben',
  run: (h) => updateFloor(h, floorId, (f) => moveVertexInFloor(f, from, to)),
})

/**
 * Setzt die exakte Länge einer Wand (Nachmessen). Punkt b wird verschoben,
 * angeschlossene Wände und Raumecken an b wandern mit.
 */
export const setWallLength = (floorId: string, wallId: string, length: number): Command => ({
  label: 'Wandlänge setzen',
  run: (h) =>
    updateFloor(h, floorId, (f) => {
      const wall = f.walls.find((w) => w.id === wallId)
      if (!wall || length <= 0) return f
      return moveVertexInFloor(f, wall.b, setLength(wall.a, wall.b, length))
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

/** Gestaltung eines Raums ändern (Wandfarbe, Boden, Außenbereich, Dach, Decke); undefined entfernt eine Angabe */
export const updateRoom = (floorId: string, roomId: string, patch: Partial<Omit<Room, 'id'>>): Command => ({
  label: 'Raum ändern',
  run: (h) =>
    updateFloor(h, floorId, (f) => (f.rooms.some((r) => r.id === roomId) ? { ...f, rooms: f.rooms.map((r) => (r.id === roomId ? stripUndefined({ ...r, ...patch }) : r)) } : f)),
})

/** Etage ändern (Name, Fassadenfarbe) */
export const updateFloorProps = (floorId: string, patch: Partial<Pick<Floor, 'name' | 'facade'>>): Command => ({
  label: 'Etage ändern',
  run: (h) => updateFloor(h, floorId, (f) => stripUndefined({ ...f, ...patch })),
})

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}

export const deleteElement = (floorId: string, kind: ElementKind, id: string): Command => ({
  label: 'Element löschen',
  run: (h) =>
    updateFloor(h, floorId, (f) => {
      switch (kind) {
        case 'wall':
          // Öffnungen und Schalter in der Wand verschwinden mit
          return { ...f, walls: f.walls.filter((w) => w.id !== id), openings: f.openings.filter((o) => o.wallId !== id), fixtures: f.fixtures.filter((x) => x.wallId !== id) }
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

export const addOpening = (floorId: string, opening: Omit<Opening, 'id'>, id = newId()): Command => ({
  label: opening.kind === 'window' ? 'Fenster einsetzen' : 'Tür einsetzen',
  run: (h) =>
    updateFloor(h, floorId, (f) => {
      const wall = f.walls.find((w) => w.id === opening.wallId)
      if (!wall) return f
      return { ...f, openings: [...f.openings, clampOpening({ ...opening, id }, dist(wall.a, wall.b))] }
    }),
})

export const updateOpening = (floorId: string, id: string, patch: Partial<Omit<Opening, 'id' | 'wallId'>>): Command => ({
  label: 'Öffnung ändern',
  run: (h) =>
    updateFloor(h, floorId, (f) => {
      const o = f.openings.find((x) => x.id === id)
      const wall = o && f.walls.find((w) => w.id === o.wallId)
      if (!o || !wall) return f
      const next = clampOpening({ ...o, ...patch }, dist(wall.a, wall.b))
      return { ...f, openings: f.openings.map((x) => (x.id === id ? next : x)) }
    }),
})

export const addFurniture = (floorId: string, item: Omit<Furniture, 'id'>, id = newId()): Command => ({
  label: `${item.name} hinzufügen`,
  run: (h) => updateFloor(h, floorId, (f) => ({ ...f, furniture: [...f.furniture, { ...item, id }] })),
})

export const updateFurniture = (floorId: string, id: string, patch: Partial<Omit<Furniture, 'id'>>): Command => ({
  label: 'Möbel ändern',
  run: (h) =>
    updateFloor(h, floorId, (f) => ({ ...f, furniture: f.furniture.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
})

export const addFixture = (floorId: string, fixture: Fixture): Command => ({
  label: `${fixture.name} setzen`,
  run: (h) => updateFloor(h, floorId, (f) => ({ ...f, fixtures: [...f.fixtures, fixture] })),
})

export const updateFixture = (floorId: string, id: string, patch: Partial<Omit<Fixture, 'id'>>): Command => ({
  label: 'Schalter ändern',
  run: (h) =>
    updateFloor(h, floorId, (f) => {
      const cur = f.fixtures.find((x) => x.id === id)
      if (!cur || Object.entries(patch).every(([k, v]) => JSON.stringify(cur[k as keyof Fixture]) === JSON.stringify(v))) return f
      return { ...f, fixtures: f.fixtures.map((x) => (x.id === id ? { ...x, ...patch } : x)) }
    }),
})

/** Rechteckiger Raum mit vier Wänden in einem Schritt (z. B. aus der Foto-Vermessung). */
export const addRectRoom = (floorId: string, name: string, origin: Vec2, width: number, depth: number, roomId = newId()): Command => ({
  label: `${name} anlegen`,
  run: (h) =>
    updateFloor(h, floorId, (f) => {
      if (!(width > 0 && depth > 0)) return f
      const { x, y } = origin
      const pts = [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + depth },
        { x, y: y + depth },
      ]
      const walls = pts.map((a, i) => ({ id: newId(), a, b: pts[(i + 1) % 4], thickness: DEFAULTS.wallThickness, height: DEFAULTS.wallHeight }))
      return { ...f, walls: [...f.walls, ...walls], rooms: [...f.rooms, { id: roomId, name, polygon: pts }] }
    }),
})

export const setUnderlay = (floorId: string, underlay: Underlay | undefined): Command => ({
  label: underlay ? 'Vorlage einfügen' : 'Vorlage entfernen',
  run: (h) => updateFloor(h, floorId, (f) => ({ ...f, underlay })),
})

export const updateUnderlay = (floorId: string, patch: Partial<Omit<Underlay, 'assetId'>>): Command => ({
  label: 'Vorlage ändern',
  run: (h) => updateFloor(h, floorId, (f) => (f.underlay ? { ...f, underlay: { ...f.underlay, ...patch } } : f)),
})

/**
 * Setzt den Maßstab der Vorlage: Die Strecke p1–p2 (im Plan) soll in Wirklichkeit realLength Meter lang sein.
 * Das Bild wird um p1 skaliert, p1 bleibt also an seinem Platz.
 */
export function calibrateUnderlay(floorId: string, p1: Vec2, p2: Vec2, realLength: number): Command {
  return {
    label: 'Maßstab setzen',
    run: (h) =>
      updateFloor(h, floorId, (f) => {
        const u = f.underlay
        const d = dist(p1, p2)
        if (!u || d < 1e-9 || realLength <= 0) return f
        const k = realLength / d
        return {
          ...f,
          underlay: {
            ...u,
            metersPerPx: u.metersPerPx * k,
            origin: { x: p1.x + (u.origin.x - p1.x) * k, y: p1.y + (u.origin.y - p1.y) * k },
          },
        }
      }),
  }
}

export const addFloor = (name: string, level: number, floor = createFloor(name, level)): Command => ({
  label: 'Etage hinzufügen',
  run: (h) => ({ ...h, floors: [...h.floors, floor].sort((a, b) => a.level - b.level) }),
})

export const renameHome = (name: string): Command => ({
  label: 'Haus umbenennen',
  run: (h) => ({ ...h, name }),
})

export const addAutomation = (a: Omit<Automation, 'id'>, id = newId()): Command => ({
  label: 'Automation hinzufügen',
  run: (h) => ({ ...h, automations: [...(h.automations ?? []), { ...a, id }] }),
})

export const updateAutomation = (id: string, patch: Partial<Omit<Automation, 'id'>>): Command => ({
  label: 'Automation ändern',
  run: (h) => (h.automations?.some((a) => a.id === id) ? { ...h, automations: h.automations.map((a) => (a.id === id ? { ...a, ...patch } : a)) } : h),
})

export const deleteAutomation = (id: string): Command => ({
  label: 'Automation entfernen',
  run: (h) => (h.automations?.some((a) => a.id === id) ? { ...h, automations: h.automations.filter((a) => a.id !== id) } : h),
})

export const setVacation = (vacation: Home['vacation']): Command => ({
  label: vacation?.active ? 'Urlaubsmodus an' : 'Urlaubsmodus aus',
  run: (h) => ({ ...h, vacation }),
})

/** Führt einen Befehl aus und pflegt Revision und Zeitstempel. */
export function apply(home: Home, cmd: Command, now = new Date()): Home {
  const next = cmd.run(home)
  if (next === home) return home
  return { ...next, revision: home.revision + 1, updatedAt: now.toISOString() }
}
