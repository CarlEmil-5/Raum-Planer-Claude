import { actionLabel, deviceKindOf, isClimateKind, isSensorKind, switchAction, TEMP_RANGE, type DeviceAction, type DeviceKind } from './devices'
import { hubFloors, type HubDevice } from './hub'
import type { Home } from './model'
import { SCENES, sceneSteps, type SceneStep } from './scenes'

/**
 * Sprachbefehle auf Deutsch, z. B. „Licht im Wohnzimmer an“, „Bad auf 23 Grad“, „alle Rollläden runter“, „Filmabend“.
 * Reine Textauswertung ohne Netz: Die Spracherkennung des Browsers liefert den Text, hier wird er verstanden.
 */

export interface VoiceResult {
  steps: SceneStep[]
  /** Antwort für die Anzeige, z. B. „Licht Küche eingeschaltet“ */
  reply: string
  understood: boolean
}

/** Kleinbuchstaben, Umlaute vereinheitlicht, Satzzeichen weg */
export const normalize = (t: string): string =>
  t
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9,. ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const KIND_WORDS: [DeviceKind, RegExp][] = [
  ['light', /\b(licht|lichter|lampe|lampen|beleuchtung)\b/],
  ['cover', /\b(rolllaeden|rollladen|rollladen|rolladen|rollaeden|rollo|rollos|jalousie|jalousien)\b/],
  ['heater', /\b(heizung|heizungen|heizkoerper)\b/],
  ['ac', /\b(klima|klimaanlage|klimaanlagen)\b/],
  ['outlet', /\b(steckdose|steckdosen)\b/],
  ['media', /\b(fernseher|tv|fernsehen)\b/],
]

/** Andere Wörter für Räume: gesprochen → Teil des Raumnamens */
const ROOM_SYNONYMS: Record<string, string> = {
  wohnzimmer: 'wohnen',
  esszimmer: 'essen',
  buero: 'arbeitszimmer',
  badezimmer: 'bad',
  schlafraum: 'schlafzimmer',
  diele: 'flur',
  gang: 'flur',
}

const ON = /\b(an|ein|einschalten|anschalten|anmachen|oeffnen|hoch|rauf|auf)\b/
const OFF = /\b(aus|ausschalten|ausmachen|abschalten|schliessen|runter|zu|herunter)\b/

function wordsOf(name: string): string[] {
  return normalize(name)
    .split(' ')
    .filter((w) => w.length > 2)
}

/** Räume, deren Name im Text vorkommt (auch über Synonyme) */
function matchRooms(text: string, home: Home) {
  const spoken = text.split(' ').map((w) => ROOM_SYNONYMS[w] ?? w)
  return hubFloors(home).flatMap((f) => f.rooms.filter((r) => r.id && wordsOf(r.name).some((w) => spoken.includes(w))))
}

const withVerb = (d: HubDevice, a: DeviceAction): string => {
  if (a.type === 'set_temperature') return `${d.item.name} auf ${String(a.value).replace('.', ',')} °C`
  if (a.type === 'set_brightness') return `${d.item.name} auf ${a.value} %`
  const to = a.type === 'turn_on' || a.type === 'open' ? 'on' : 'off'
  return `${d.item.name}: ${actionLabel(d.kind, to)}`
}

export function parseVoiceCommand(raw: string, home: Home): VoiceResult {
  const text = normalize(raw)
  const fail = (reply = `Das habe ich nicht verstanden: „${raw.trim()}“`): VoiceResult => ({ steps: [], reply, understood: false })
  if (!text) return fail('Ich habe nichts gehört.')

  // Szenen beim Namen: „Filmabend“, „gute Nacht“, „Szene guten Morgen“
  for (const sc of SCENES) {
    const name = normalize(sc.label)
    if (text.includes(name) || (sc.id === 'morning' && /\bguten morgen\b/.test(text))) {
      const steps = sceneSteps(home, sc.id)
      return steps.length ? { steps, reply: `Szene „${sc.label}“`, understood: true } : fail('Für diese Szene gibt es keine passenden Geräte.')
    }
  }

  const all = hubFloors(home).flatMap((f) => f.rooms.flatMap((r) => r.devices)).filter((d) => !isSensorKind(d.kind))
  // Ein Gerät beim vollen Namen („Steckdose Küche“) hat Vorrang
  const named = all.filter((d) => text.includes(normalize(d.item.name)))
  const kinds = KIND_WORDS.filter(([, re]) => re.test(text)).map(([k]) => k)
  const rooms = matchRooms(text, home)
  const everywhere = /\b(alle|ueberall|ganze haus|ganzen haus)\b/.test(text)

  const temp = /(\d{1,2}(?:[.,]\d)?)\s*(grad|°|c\b)/.exec(text) ?? (/\bauf (\d{1,2}(?:[.,]5)?)$/.exec(text) && (kinds.some(isClimateKind) || !kinds.length) ? /\bauf (\d{1,2}(?:[.,]5)?)$/.exec(text) : null)
  const dim = /(\d{1,3})\s*(prozent|%)/.exec(text)

  let targets: HubDevice[]
  if (named.length) targets = named
  else {
    const roomIds = new Set(rooms.map((r) => r.id))
    targets = all.filter((d) => (everywhere || !rooms.length ? true : roomIds.has(roomOfHub(home, d))))
    if (kinds.length) targets = targets.filter((d) => kinds.includes(d.kind))
    else if (temp) targets = targets.filter((d) => isClimateKind(d.kind))
    else if (dim) targets = targets.filter((d) => d.kind === 'light')
    else if (rooms.length) targets = targets.filter((d) => d.kind === 'light')
    else return fail()
    // Ohne Raum und ohne „alle“ nur dann alles, wenn es eindeutig ist
    if (!rooms.length && !everywhere && targets.length > 1 && !kinds.includes('media')) return fail(`Welcher Raum? Sag zum Beispiel „${kindWord(kinds[0] ?? targets[0].kind)} im ${firstRoom(home)} ${temp ? 'auf 21 Grad' : 'an'}“ oder „alle ${kindWord(kinds[0] ?? targets[0].kind)} …“.`)
  }
  if (!targets.length) return fail('Dazu habe ich kein passendes Gerät gefunden.')

  const steps: SceneStep[] = []
  for (const d of targets) {
    let a: DeviceAction | undefined
    if (temp && isClimateKind(d.kind)) {
      const r = TEMP_RANGE[d.kind]
      a = { type: 'set_temperature', value: Math.min(r.max, Math.max(r.min, Number(temp[1].replace(',', '.')))) }
    } else if (dim && d.kind === 'light') a = { type: 'set_brightness', value: Math.min(100, Number(dim[1])) }
    else if (OFF.test(text) && !(d.kind === 'cover' && /\bauf\b/.test(text) && !/\b(zu|runter|schliessen)\b/.test(text))) a = switchAction(d.kind, 'off')
    else if (ON.test(text)) a = switchAction(d.kind, 'on')
    if (a) steps.push({ item: d.item, action: a })
  }
  if (!steps.length) return fail('Soll ich an- oder ausschalten?')
  const reply = steps.length <= 2 ? steps.map((s) => withVerb(targets.find((t) => t.item === s.item)!, s.action)).join(', ') : `${steps.length} Geräte: ${describeBulk(steps)}`
  return { steps, reply, understood: true }
}

function roomOfHub(home: Home, d: HubDevice): string {
  for (const f of hubFloors(home)) for (const r of f.rooms) if (r.devices.some((x) => x.item.id === d.item.id)) return r.id
  return ''
}

const kindWord = (k: DeviceKind) => ({ light: 'Licht', cover: 'Rollläden', heater: 'Heizung', ac: 'Klimaanlage', outlet: 'Steckdose', media: 'Fernseher' })[k as 'light'] ?? 'Gerät'
const firstRoom = (home: Home) => hubFloors(home)[0]?.rooms.find((r) => r.id)?.name ?? 'Wohnzimmer'

function describeBulk(steps: SceneStep[]): string {
  const a = steps[0].action
  if (a.type === 'set_temperature') return `auf ${String(a.value).replace('.', ',')} °C`
  if (a.type === 'set_brightness') return `auf ${a.value} %`
  const kind = deviceKindOf(steps[0].item)
  return actionLabel(kind, a.type === 'turn_on' || a.type === 'open' ? 'on' : 'off')
}
