import { z } from 'zod'

/**
 * Datenmodell der App. Alle Längen in Metern, alle Winkel in Grad.
 * Koordinaten gelten pro Etage, Ursprung oben links, y wächst nach unten (wie im 2D-Plan).
 */

export const SCHEMA_VERSION = 9

export const Vec2 = z.object({ x: z.number(), y: z.number() })
export type Vec2 = z.infer<typeof Vec2>

const Id = z.string().min(1)

export const Wall = z.object({
  id: Id,
  a: Vec2,
  b: Vec2,
  /** Wandstärke in m */
  thickness: z.number().positive(),
  /** Wandhöhe in m */
  height: z.number().positive(),
})
export type Wall = z.infer<typeof Wall>

export const OpeningKind = z.enum(['door', 'window', 'opening'])
export const Opening = z.object({
  id: Id,
  wallId: Id,
  kind: OpeningKind,
  /** Abstand vom Wandanfang (Punkt a) bis zur Mitte der Öffnung, in m */
  offset: z.number().nonnegative(),
  width: z.number().positive(),
  height: z.number().positive(),
  /** Brüstungshöhe, bei Türen 0 */
  sill: z.number().nonnegative(),
})
export type Opening = z.infer<typeof Opening>

/** Farbe als #rrggbb */
export const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/)

/** Bodenbelag eines Raums; ohne Angabe ergibt er sich aus dem Raumnamen (Bad und Küche Fliesen, sonst Dielen) */
export const FloorSurface = z.enum(['wood', 'tiles', 'carpet', 'grass', 'stone', 'deck'])
export type FloorSurface = z.infer<typeof FloorSurface>

export const Room = z.object({
  id: Id,
  name: z.string(),
  /** Umriss als geschlossenes Polygon (letzter Punkt wird nicht wiederholt) */
  polygon: z.array(Vec2).min(3),
  /** Wandfarbe innen */
  color: HexColor.optional(),
  /** Bodenbelag */
  surface: FloorSurface.optional(),
  /** Außenbereich (Garten, Terrasse): ohne Decke und Deckenleuchte */
  outdoor: z.boolean().optional(),
  /** Satteldach über dem Raum (First entlang der längeren Seite) in dieser Farbe */
  roof: z.object({ color: HexColor }).optional(),
  /** Decke mit Sternenhimmel (z. B. Heimkino) */
  ceiling: z.enum(['plain', 'stars']).optional(),
})
export type Room = z.infer<typeof Room>

/** Verknüpfung eines Elements mit einem echten Gerät. Provider-neutral, damit weitere Adapter dazukommen. */
export const DeviceLink = z.object({
  provider: z.enum(['home_assistant', 'homekit', 'matter', 'demo']),
  /** z. B. "light.wohnzimmer" bei Home Assistant */
  ref: z.string().min(1),
})
export type DeviceLink = z.infer<typeof DeviceLink>

/** Ein fester Schaltzeitpunkt: Uhrzeit, Aktion und Wochentage (0 = Sonntag bis 6 = Samstag) */
export const ScheduleEntry = z.object({
  id: Id,
  /** Uhrzeit „HH:MM“ in Ortszeit */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  /** on = einschalten bzw. hochfahren, off = ausschalten bzw. runterfahren */
  action: z.enum(['on', 'off']),
  days: z.array(z.number().int().min(0).max(6)),
  enabled: z.boolean().default(true),
})
export type ScheduleEntry = z.infer<typeof ScheduleEntry>

export const Furniture = z.object({
  id: Id,
  name: z.string(),
  /** Bibliotheksform, z. B. "sofa", "bed", "table", "box" */
  shape: z.string(),
  position: Vec2,
  rotation: z.number(),
  size: z.object({ w: z.number().positive(), d: z.number().positive(), h: z.number().positive() }),
  note: z.string().default(''),
  /** Steuerbares Gerät, z. B. ein Smart-TV */
  device: DeviceLink.optional(),
  /** Feste Schaltzeiten (Zeitplan) */
  schedule: z.array(ScheduleEntry).optional(),
})
export type Furniture = z.infer<typeof Furniture>

/**
 * panel = Hauspanel (Tablet an der Wand), öffnet die Hauszentrale; heater = Heizkörper mit Thermostat; ac = Klimaanlage (Wandgerät);
 * contact = Fensterkontakt (meldet offen/zu), smoke = Rauchmelder, motion = Bewegungsmelder
 */
export const FixtureKind = z.enum(['switch', 'socket', 'light_outlet', 'blind', 'network', 'panel', 'heater', 'ac', 'contact', 'smoke', 'motion'])
export type FixtureKind = z.infer<typeof FixtureKind>



export const Fixture = z.object({
  id: Id,
  kind: FixtureKind,
  name: z.string(),
  /** Lage im Plan. Bei Wandmontage ergibt sie sich aus Wand, offset und side (siehe fixtures.ts). */
  position: Vec2,
  /** Montagehöhe über Fußboden in m */
  mountHeight: z.number().nonnegative(),
  wallId: Id.optional(),
  /** Abstand vom Wandanfang (Punkt a) in m, nur bei Wandmontage */
  offset: z.number().nonnegative().optional(),
  /** Wandseite: 1 = in Richtung der Wandnormalen n = (-u.y, u.x), -1 = Gegenseite */
  side: z.union([z.literal(1), z.literal(-1)]).optional(),
  /** Raum, zu dem der Schalter gehört (Lichtschalter schalten dessen Licht) */
  roomId: Id.optional(),
  /** Gesteuerte bzw. überwachte Fenster (Öffnungs-IDs) bei Rollladenschaltern und Fensterkontakten */
  targets: z.array(Id).optional(),
  /** Licht lässt sich dimmen */
  dimmable: z.boolean().optional(),
  device: DeviceLink.optional(),
  /** Feste Schaltzeiten (Zeitplan) */
  schedule: z.array(ScheduleEntry).optional(),
})
export type Fixture = z.infer<typeof Fixture>

/** Grundriss-Foto als Vorlage zum Nachzeichnen. Das Bild selbst liegt getrennt im Speicher (assetId). */
export const Underlay = z.object({
  assetId: Id,
  /** Lage der linken oberen Bildecke im Plan, in m */
  origin: Vec2,
  /** Maßstab: Meter pro Bildpixel */
  metersPerPx: z.number().positive(),
  /** Bildgröße in Pixeln */
  width: z.number().positive(),
  height: z.number().positive(),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
})
export type Underlay = z.infer<typeof Underlay>

export const Floor = z.object({
  id: Id,
  name: z.string(),
  /** Reihenfolge, 0 = Erdgeschoss, -1 = Keller */
  level: z.number().int(),
  /** Höhe des Fußbodens über Erdgeschoss in m */
  elevation: z.number(),
  walls: z.array(Wall),
  openings: z.array(Opening),
  rooms: z.array(Room),
  furniture: z.array(Furniture),
  fixtures: z.array(Fixture),
  underlay: Underlay.optional(),
  /** Fassadenfarbe: Außenseiten der Wände dieser Etage */
  facade: HexColor.optional(),
})
export type Floor = z.infer<typeof Floor>

const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

/** Auslöser einer Automation: feste Uhrzeit, Sonnenauf- oder -untergang (mit Versatz in Minuten) oder ein Melder */
export const AutomationTrigger = z.discriminatedUnion('type', [
  z.object({ type: z.literal('time'), time: Clock, days: z.array(z.number().int().min(0).max(6)) }),
  z.object({ type: z.literal('sun'), event: z.enum(['sunrise', 'sunset']), offset: z.number().int().min(-180).max(180), days: z.array(z.number().int().min(0).max(6)) }),
  /** Melder (Fixture-ID) wird aktiv (Fenster offen, Bewegung, Rauch) oder wieder ruhig */
  z.object({ type: z.literal('sensor'), deviceId: Id, to: z.enum(['active', 'inactive']) }),
])
export type AutomationTrigger = z.infer<typeof AutomationTrigger>

/** Aktion einer Automation: Szene ausführen oder ein Gerät (Fixture- oder Möbel-ID) bzw. alle Geräte einer Art schalten */
export const AutomationAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('scene'), scene: z.enum(['morning', 'movie', 'night', 'away']) }),
  z.object({ type: z.literal('device'), deviceId: Id, to: z.enum(['on', 'off']) }),
  z.object({ type: z.literal('all'), kind: z.enum(['light', 'cover', 'heater', 'ac', 'outlet', 'media']), to: z.enum(['on', 'off']) }),
])
export type AutomationAction = z.infer<typeof AutomationAction>

/** „Wenn …, dann …“-Regel */
export const Automation = z.object({
  id: Id,
  trigger: AutomationTrigger,
  action: AutomationAction,
  enabled: z.boolean(),
})
export type Automation = z.infer<typeof Automation>

/** Urlaubsmodus: Heizung abgesenkt, Anwesenheitssimulation; returnAt = Rückkehr (ISO-Zeit), ab 2 h vorher wird vorgeheizt */
export const Vacation = z.object({ active: z.boolean(), returnAt: z.string().optional() })
export type Vacation = z.infer<typeof Vacation>

export const Home = z.object({
  id: Id,
  name: z.string(),
  schemaVersion: z.literal(SCHEMA_VERSION),
  floors: z.array(Floor).min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** Wird bei jeder Änderung erhöht, Grundlage für den späteren Sync */
  revision: z.number().int().nonnegative(),
  /** Aus einer Vorlage erzeugt (Beispielwohnung): erlaubt das automatische Aktualisieren auf neue Vorlagen */
  template: z.object({ id: z.literal('sample'), version: z.number().int().nonnegative() }).optional(),
  automations: z.array(Automation).optional(),
  vacation: Vacation.optional(),
})
export type Home = z.infer<typeof Home>

export const DEFAULTS = {
  wallThickness: 0.12,
  wallHeight: 2.5,
  floorHeight: 2.75,
  /** Rohbaumaße neuer Öffnungen in m */
  door: { width: 0.885, height: 2.01, sill: 0 },
  window: { width: 1.01, height: 1.26, sill: 0.9 },
} as const

export const newId = (): string => crypto.randomUUID()

export function createFloor(name: string, level: number): Floor {
  return {
    id: newId(),
    name,
    level,
    elevation: level * DEFAULTS.floorHeight,
    walls: [],
    openings: [],
    rooms: [],
    furniture: [],
    fixtures: [],
  }
}

export function createHome(name: string, now = new Date()): Home {
  const stamp = now.toISOString()
  return {
    id: newId(),
    name,
    schemaVersion: SCHEMA_VERSION,
    floors: [createFloor('Erdgeschoss', 0)],
    createdAt: stamp,
    updatedAt: stamp,
    revision: 0,
  }
}
