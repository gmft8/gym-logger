import { describe, expect, it } from 'vitest'
import { medals, personalBests, sessionSummary, streak } from './awards'
import { addDays } from './dates'
import type { Exercise, Kind, Session, SetEntry, SetValues } from './model'

const MON = '2027-01-04'
const session = (date: string, finished = true): Session =>
  ({ id: date, date, weekday: 1, startedAt: 1, finishedAt: finished ? 2 : undefined, notes: '', planSnapshot: { title: '', exerciseIds: [] } })
/** `counts[i]` finished sessions in week i. */
const weeks = (...counts: number[]) =>
  counts.flatMap((n, w) => Array.from({ length: n }, (_, d) => session(addDays(MON, w * 7 + d))))
const dayOf = (week: number, day = 6) => addDays(MON, week * 7 + day)

describe('streak', () => {
  it('starts at zero', () => expect(streak([], 4, MON)).toEqual({ current: 0, best: 0, thisWeek: 0, goal: 4 }))
  it('counts weeks in a row that meet the goal', () =>
    expect(streak(weeks(4, 5, 4), 4, dayOf(2))).toMatchObject({ current: 3, best: 3, thisWeek: 4 }))
  it('is not broken by a week still in progress', () =>
    expect(streak(weeks(4, 4, 1), 4, dayOf(2, 2))).toMatchObject({ current: 2, thisWeek: 1 }))
  it('breaks once a week ends short, and remembers the best', () => {
    expect(streak(weeks(4, 4, 3), 4, dayOf(3, 0))).toMatchObject({ current: 0, best: 2 })
    expect(streak(weeks(4, 4, 0, 4), 4, dayOf(3))).toMatchObject({ current: 1, best: 2 })
  })
  it('ignores unfinished sessions', () =>
    expect(streak([...weeks(3), session(dayOf(0, 5), false)], 4, dayOf(0))).toMatchObject({ current: 0, thisWeek: 3 }))
})

const ex = (kind: Kind): Exercise => ({
  id: 'x', name: 'X', group: 'push', kind, perSide: false, range: { min: 5, max: 8 }, increment: 2.5, restSec: 0, archived: false,
})
const log = (kind: Kind, ...days: SetValues[][]) => {
  const sessions = days.map((_, i) => session(addDays(MON, i)))
  const sets = days.flatMap((d, i) => d.map((v, j): SetEntry =>
    ({ id: `${i}-${j}`, sessionId: sessions[i].id, exerciseId: 'x', order: j, completedAt: 0, ...v })))
  return personalBests([ex(kind)], sessions, sets).map((b) => b.date)
}

describe('personal bests', () => {
  it('needs a baseline, then a heavier load', () =>
    expect(log('weighted', [{ loadKg: 60, reps: 8 }], [{ loadKg: 60, reps: 8 }], [{ loadKg: 62.5, reps: 5 }])).toEqual([addDays(MON, 2)]))
  it('does not reward a load below the rep range, or a warm-up', () =>
    expect(log('weighted', [{ loadKg: 60, reps: 8 }], [{ loadKg: 80, reps: 2 }], [{ loadKg: 80, reps: 5, warmup: true }])).toEqual([]))
  it('counts once per session', () =>
    expect(log('weighted', [{ loadKg: 60, reps: 8 }], [{ loadKg: 65, reps: 5 }, { loadKg: 70, reps: 5 }])).toHaveLength(1))
  it('counts more reps or less assistance for bodyweight', () =>
    expect(log('bodyweight', [{ loadKg: -10, reps: 6 }], [{ loadKg: -10, reps: 7 }], [{ loadKg: -5, reps: 5 }], [{ loadKg: -10, reps: 9 }])).toHaveLength(2))
})

describe('medals', () => {
  const base = { sets: [], cardio: [], exercises: [], goal: 4, planned: 6, today: dayOf(3) }
  const get = (id: string, sessions: Session[], extra = {}) => medals({ ...base, sessions, ...extra }).find((m) => m.id === id)!
  it('gives a tier on the day its total was reached', () => {
    const m = get('sessions', weeks(4, 4))
    expect(m).toMatchObject({ value: 8, tier: 'Bronze', next: { tier: 'Silver', at: 25 } })
    expect(m.tiers[0].earned).toBe(dayOf(1, 0))
  })
  it('keeps a streak medal after the streak ends', () => {
    const m = get('streak', weeks(4, 4, 4, 0))
    expect(m).toMatchObject({ value: 3, tier: 'Bronze' })
    expect(m.tiers[0].earned).toBe(dayOf(2, 3))
  })
  it('needs every planned session for a full week', () => {
    expect(get('perfect', weeks(5)).tier).toBeUndefined()
    expect(get('perfect', weeks(6)).tier).toBe('Bronze')
  })
  it('adds up cardio and carries', () => {
    const s = weeks(1)
    const cardio = Array.from({ length: 10 }, (_, i) => ({ id: `${i}`, sessionId: s[0].id, type: 'Bike', intensity: 'zone2', durationSec: 1800, completedAt: 0 }))
    expect(get('cardio', s, { cardio })).toMatchObject({ value: 5, tier: 'Bronze' })
    const sets = Array.from({ length: 25 }, (_, i) => ({ id: `${i}`, sessionId: s[0].id, exerciseId: 'x', order: i, completedAt: 0, metres: 40 }))
    expect(get('carries', s, { sets, exercises: [ex('carry')] }).tier).toBe('Bronze')
  })
})

describe('session summary', () => {
  const sessions = weeks(4, 1)
  const sets = [60, 62.5, 62.5, 62.5, 65].map((loadKg, i): SetEntry =>
    ({ id: `${i}`, sessionId: sessions[i].id, exerciseId: 'x', order: 1, completedAt: 0, loadKg, reps: 5 }))
  const data = { sessions, sets, cardio: [], exercises: [ex('weighted')], goal: 4, planned: 6, today: dayOf(1, 0) }
  it('gives the bests and medals of that session only', () => {
    const last = sessionSummary(sessions[4], data)
    expect(last.sets).toBe(1)
    expect(last.bests).toMatchObject([{ exerciseId: 'x', load: 65, amount: 5 }])
    expect(last.earned).toEqual([{ name: 'Showing up', tier: 'Bronze' }])
    expect(last.streak).toMatchObject({ current: 1, thisWeek: 1 })
  })
  it('judges an older session by the log at the time, without a streak', () =>
    expect(sessionSummary(sessions[2], data)).toMatchObject({ bests: [], earned: [], streak: undefined }))
})
