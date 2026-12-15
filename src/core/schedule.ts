import { newId, type ScheduleEntry } from './model'

/**
 * Zeitpläne: feste Schaltzeiten je Gerät, z. B. „Mo bis Fr um 07:00 hochfahren“.
 * Reine Logik ohne Uhr: Wer prüft, gibt die Zeitspanne seit der letzten Prüfung mit.
 */

/** Wochentage in der Anzeigereihenfolge Montag bis Sonntag (Date.getDay: 0 = Sonntag) */
export const WEEKDAYS: readonly { day: number; short: string }[] = [
  { day: 1, short: 'Mo' },
  { day: 2, short: 'Di' },
  { day: 3, short: 'Mi' },
  { day: 4, short: 'Do' },
  { day: 5, short: 'Fr' },
  { day: 6, short: 'Sa' },
  { day: 0, short: 'So' },
]
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0]

/** Längste Lücke, die nachgeholt wird (z. B. nach einem schlafenden Tab): eine Stunde */
const MAX_CATCH_UP_MS = 60 * 60 * 1000

export const newScheduleEntry = (action: 'on' | 'off', time = action === 'on' ? '07:00' : '22:00'): ScheduleEntry => ({ id: newId(), time, action, days: [...ALL_DAYS], enabled: true })

const minuteOf = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/**
 * Einträge, deren Schaltzeit in der Spanne (from, to] liegt, in zeitlicher Reihenfolge.
 * Längere Spannen werden auf die letzte Stunde gekürzt, damit nach langer Pause nicht alles nachgeholt wird.
 */
export function dueEntries(entries: readonly ScheduleEntry[] | undefined, from: Date, to: Date): ScheduleEntry[] {
  if (!entries?.length || to <= from) return []
  const start = new Date(Math.max(from.getTime(), to.getTime() - MAX_CATCH_UP_MS))
  const hits: { at: number; e: ScheduleEntry }[] = []
  // Jede volle Minute in der Spanne prüfen (höchstens 60)
  const t = new Date(start)
  t.setSeconds(0, 0)
  if (t <= start) t.setMinutes(t.getMinutes() + 1)
  for (; t <= to; t.setMinutes(t.getMinutes() + 1)) {
    const minute = t.getHours() * 60 + t.getMinutes()
    for (const e of entries) if (e.enabled !== false && e.days.includes(t.getDay()) && minuteOf(e.time) === minute) hits.push({ at: t.getTime(), e })
  }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.e)
}

/** Kurzbeschreibung der Tage, z. B. „Täglich“, „Mo bis Fr“, „Sa, So“ */
export function describeDays(days: readonly number[]): string {
  const set = new Set(days)
  if (set.size === 7) return 'Täglich'
  if (set.size === 0) return 'Nie'
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return 'Mo bis Fr'
  if (set.size === 2 && set.has(6) && set.has(0)) return 'Sa, So'
  return WEEKDAYS.filter((w) => set.has(w.day))
    .map((w) => w.short)
    .join(', ')
}

/** Restzeit als „mm:ss“ bzw. „h:mm:ss“ */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
