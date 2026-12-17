import { defaultState, isClimate, isSensor, reduceDevice, stepClimate, stepCover, stepSensor, type DeviceAction, type DeviceKind, type DeviceProvider, type DeviceState } from '../../core/devices'

const STORE_KEY = 'raumplaner.demoDevices'
const TICK_MS = 100

/**
 * Demo-Anbieter: simuliert Lichter, Rollläden, Steckdosen, Fernseher, Heizkörper und Klimaanlagen im Browser, ganz ohne echtes Gerät und ohne Konto.
 * Zustände bleiben im localStorage, Rollläden fahren in Echtzeit, die gemessene Temperatur folgt Heizung und Klimaanlage.
 */
export function createDemoProvider(storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()): DeviceProvider {
  const states = new Map<string, DeviceState>(load(storage))
  // Geräte, die schon einmal geschaltet oder vorbelegt wurden (nicht nur gelesen)
  const known = new Set(states.keys())
  const listeners = new Set<() => void>()
  let timer: ReturnType<typeof setInterval> | undefined
  let version = 0

  const key = (ref: string, kind: DeviceKind) => `${kind}:${ref}`
  const changed = () => {
    version++
    listeners.forEach((l) => l())
  }
  const save = () => {
    try {
      // Fahrende Rollläden werden mit ihrem Ziel gespeichert, damit sie nach dem Neuladen dort stehen
      const plain = [...states].filter(([k]) => known.has(k)).map(([k, s]) => [k, s.kind === 'cover' && s.target !== null ? { ...s, position: s.target, target: null } : s])
      storage?.setItem(STORE_KEY, JSON.stringify(plain))
    } catch {
      /* ohne Speicher geht es auch */
    }
  }
  const get = (ref: string, kind: DeviceKind): DeviceState => {
    const k = key(ref, kind)
    let s = states.get(k)
    if (!s) {
      s = defaultState(kind)
      states.set(k, s)
    }
    return s
  }
  /** Muss noch etwas laufen (fahrender Rollladen, Temperatur noch nicht am Ziel)? */
  const busy = (s: DeviceState) => (s.kind === 'cover' ? s.target !== null : isClimate(s) ? stepClimate(s, TICK_MS / 1000) !== s : s.kind === 'motion' ? s.active : false)
  const tick = () => {
    let moving = false
    let visible = false
    for (const [k, s] of states) {
      if (s.kind === 'cover' && s.target !== null) {
        const next = stepCover(s, TICK_MS / 1000)
        states.set(k, next)
        visible = true
        if (next.target !== null) moving = true
      } else if (isClimate(s)) {
        const next = stepClimate(s, TICK_MS / 1000)
        if (next === s) continue
        states.set(k, next)
        moving = true
        // Nur melden, wenn sich die angezeigte Zehntelstelle ändert: spart Neuzeichnen
        if (Math.round(next.current * 10) !== Math.round(s.current * 10) || !busy(next)) visible = true
      } else if (isSensor(s) && s.kind === 'motion' && s.active) {
        // Bewegungsmelder fällt nach der Haltezeit zurück
        const next = stepSensor(s, Date.now())
        if (next === s) {
          moving = true
          continue
        }
        states.set(k, next)
        visible = true
      }
    }
    if (!moving) {
      clearInterval(timer)
      timer = undefined
      save()
    }
    if (visible || !moving) changed()
  }
  const run = () => {
    if (!timer) timer = setInterval(tick, TICK_MS)
  }
  // Nach dem Laden weiterlaufen lassen, was noch nicht am Ziel ist (z. B. Raum heizt noch auf)
  if ([...states.values()].some(busy)) run()

  return {
    id: 'demo',
    label: 'Demo',
    get version() {
      return version
    },
    get,
    send(ref, kind, action: DeviceAction) {
      const k = key(ref, kind)
      const cur = get(ref, kind)
      const next = reduceDevice(cur, action)
      if (next === cur) return
      states.set(k, next)
      known.add(k)
      if (busy(next)) run()
      save()
      changed()
    },
    seed(ref, state) {
      const k = key(ref, state.kind)
      if (known.has(k)) return
      known.add(k)
      states.set(k, state)
      if (busy(state)) run()
      save()
      changed()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

function safeStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function load(storage: Pick<Storage, 'getItem'> | null): [string, DeviceState][] {
  try {
    const raw = storage?.getItem(STORE_KEY)
    const data: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(data)) return []
    return data.filter((e): e is [string, DeviceState] => Array.isArray(e) && typeof e[0] === 'string' && valid(e[1]))
  } catch {
    return []
  }
}

function valid(s: unknown): s is DeviceState {
  if (!s || typeof s !== 'object') return false
  const o = s as Record<string, unknown>
  if (o.kind === 'light') return typeof o.on === 'boolean' && typeof o.brightness === 'number'
  if (o.kind === 'cover') return typeof o.position === 'number' && (o.target === null || typeof o.target === 'number')
  if (o.kind === 'media' || o.kind === 'outlet') return typeof o.on === 'boolean'
  if (o.kind === 'heater' || o.kind === 'ac') return typeof o.on === 'boolean' && typeof o.target === 'number' && typeof o.current === 'number'
  if (o.kind === 'contact' || o.kind === 'smoke' || o.kind === 'motion') return typeof o.active === 'boolean' && (o.since === null || typeof o.since === 'number')
  return false
}
