import { afterEach, describe, expect, it } from 'vitest'
import { newScheduleEntry } from '../core/schedule'
import { createSampleHome } from '../core/sample'
import { deviceState } from './devices'
import { runSchedules, runTimers, startTimer, timerOf } from './automation'

describe('Timer und Zeitpläne', () => {
  const home = createSampleHome()
  const socket = home.floors[0].fixtures.find((f) => f.kind === 'socket' && f.name === 'Steckdose Küche')!
  afterEach(() => runTimers(Number.MAX_SAFE_INTEGER))

  it('Timer schaltet nach Ablauf und verschwindet', () => {
    expect(deviceState(socket)).toMatchObject({ on: false })
    startTimer(socket, 5, 'on', 0)
    expect(timerOf(socket)?.due).toBe(300_000)
    expect(runTimers(299_000)).toBe(0)
    expect(runTimers(300_000)).toBe(1)
    expect(deviceState(socket)).toMatchObject({ on: true })
    expect(timerOf(socket)).toBeUndefined()
  })

  it('Zeitplan schaltet zur eingestellten Zeit', () => {
    const withPlan = { ...socket, schedule: [newScheduleEntry('off', '22:00')] }
    const h = { ...home, floors: [{ ...home.floors[0], fixtures: [withPlan] }] }
    expect(runSchedules(h, new Date(2026, 11, 15, 21, 59, 59), new Date(2026, 11, 15, 22, 0, 0))).toBe(1)
    expect(deviceState(withPlan)).toMatchObject({ on: false })
  })
})
