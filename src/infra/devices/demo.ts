import { defaultState, reduceDevice, stepCover, type DeviceAction, type DeviceKind, type DeviceProvider, type DeviceState } from '../../core/devices'

const STORE_KEY = 'raumplaner.demoDevices'
const TICK_MS = 100

/**
 * Demo-Anbieter: simuliert Lichter, Rollläden, Steckdosen und Fernseher im Browser, ganz ohne echtes Gerät und ohne Konto.
 * Zustände bleiben im localStorage, Rollläden fahren in Echtzeit.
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
  const tick = () => {
    let moving = false
    for (const [k, s] of states) {
      if (s.kind !== 'cover' || s.target === null) continue
      const next = stepCover(s, TICK_MS / 1000)
      states.set(k, next)
      if (next.target !== null) moving = true
    }
    if (!moving) {
      clearInterval(timer)
      timer = undefined
      save()
    }
    changed()
  }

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
      if (next.kind === 'cover' && next.target !== null && !timer) timer = setInterval(tick, TICK_MS)
      save()
      changed()
    },
    seed(ref, state) {
      const k = key(ref, state.kind)
      if (known.has(k)) return
      known.add(k)
      states.set(k, state)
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
  return false
}
