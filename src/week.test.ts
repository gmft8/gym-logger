import { describe, expect, it } from 'vitest'
import type { Session } from './model'
import { PLAN } from './seed'
import { nextOpen, nextPlanned, notDone, weekDays } from './week'

// Monday 4 January 2027; Friday is the rest day.
const s = (date: string, weekday: number, finished = true): Session =>
  ({ id: `${date}-${weekday}`, date, weekday, startedAt: 1, finishedAt: finished ? 2 : undefined, notes: '', planSnapshot: { title: '', exerciseIds: [] } })
const states = (sessions: Session[], today: string) => weekDays(PLAN, sessions, today).map((d) => d.state)

describe('weekDays', () => {
  it('shows finished, started, rest and open days, ignoring last week', () =>
    expect(states([s('2027-01-03', 7), s('2027-01-04', 1), s('2027-01-05', 2, false)], '2027-01-06'))
      .toEqual(['done', 'started', 'open', 'open', 'rest', 'open', 'open']))
  it('ticks the plan day a workout belongs to, not the date it was done', () =>
    expect(states([s('2027-01-06', 2)], '2027-01-06').slice(0, 3)).toEqual(['open', 'done', 'open']))
  it('marks today', () => expect(weekDays(PLAN, [], '2027-01-10').find((d) => d.isToday)?.weekday).toBe(7))
})

it('notDone lists only earlier training days with nothing logged', () =>
  expect(notDone(weekDays(PLAN, [s('2027-01-05', 2), s('2027-01-06', 3, false)], '2027-01-08'), '2027-01-08').map((d) => d.weekday)).toEqual([1, 4]))

describe('nextPlanned', () => {
  it('skips rest days', () => expect(nextPlanned(PLAN, [], '2027-01-07')).toEqual({ title: 'Upper push', when: 'Saturday' }))
  it('says tomorrow, and crosses into next week', () =>
    expect(nextPlanned(PLAN, [], '2027-01-10')).toEqual({ title: 'Intense cardio', when: 'tomorrow' }))
  it('skips a workout done ahead of time', () =>
    expect(nextPlanned(PLAN, [s('2027-01-08', 6)], '2027-01-08')).toEqual({ title: 'Full-body functional', when: 'Sunday' }))
  it('gives nothing when every day is a rest day', () =>
    expect(nextPlanned(PLAN.map((d) => ({ ...d, isRest: true })), [], '2027-01-08')).toBeUndefined())
})

it('nextOpen goes forward, then back to what was skipped, and never to itself', () => {
  const p = (...done: boolean[]) => done.map((d, id) => ({ id, done: d }))
  expect(nextOpen(p(false, true, false), 1)?.id).toBe(2)
  expect(nextOpen(p(false, true, true), 1)?.id).toBe(0)
  expect(nextOpen(p(true, false, true), 1)).toBeUndefined()
})
