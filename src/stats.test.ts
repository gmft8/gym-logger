import { expect, it } from 'vitest'
import type { CardioEntry, Session, SetEntry } from './model'
import { estimatedMax } from './progression'
import { ticks, weeklySummary } from './stats'

const s = (date: string, finished: boolean): Session =>
  ({ id: date, date, weekday: 1, startedAt: 1, finishedAt: finished ? 2 : undefined, notes: '', planSnapshot: { title: '', exerciseIds: [] } })

it('counts finished sessions in Monday-to-Sunday weeks', () => {
  // 3 Jan 2027 is a Sunday, 4 Jan a Monday.
  const sets = [{ sessionId: '2027-01-04' }, { sessionId: '2027-01-04', warmup: true }] as SetEntry[]
  const cardio = [{ sessionId: '2027-01-03', durationSec: 1800 }] as CardioEntry[]
  expect(weeklySummary([s('2027-01-03', true), s('2027-01-04', true), s('2027-01-05', false)], sets, cardio, '2027-01-06', 2)).toEqual([
    { monday: '2026-12-28', completed: 1, sets: 0, cardioMin: 30 },
    { monday: '2027-01-04', completed: 1, sets: 1, cardioMin: 0 },
  ])
})
it('estimates a max from reps plus RIR', () => {
  expect(estimatedMax(100, 5, 5)).toBeCloseTo(133.33, 1)
  expect(estimatedMax(100, 1, 0)).toBe(100)
})
it('makes ticks that enclose the data', () => {
  expect(ticks(60, 70)).toEqual([60, 62.5, 65, 67.5, 70])
  for (const [a, b] of [[60, 60], [0, 0], [-10, 2.5], [1, 7]]) {
    const t = ticks(a, b)
    expect(t[0]).toBeLessThanOrEqual(a)
    expect(t.at(-1)).toBeGreaterThanOrEqual(b)
  }
})
