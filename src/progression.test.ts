import { describe, expect, it } from 'vitest'
import type { Exercise, Session, SetEntry, SetValues } from './model'
import { programWeek, targetFor } from './liftPlan'
import { pastSessions, prefill, reducedLoad, suggest, type PastSession } from './progression'

const base: Exercise = {
  id: 'x', name: 'X', group: 'lower', kind: 'weighted', perSide: false, range: { min: 5, max: 8 }, increment: 2.5, restSec: 60, archived: false,
}
const START = '2027-01-05'
const ctx = { date: '2027-01-12', programStart: START } // week 2
const late = { date: '2027-02-16', programStart: START } // week 7
const day = (date: string, load: number | undefined, reps: number[], rir: number | undefined = 3): PastSession =>
  ({ date, sets: reps.map((r) => ({ loadKg: load, reps: r, rir })) })

describe('program weeks', () => {
  it('counts from the first session', () => {
    expect(programWeek(undefined, START)).toBe(1)
    expect(programWeek(START, START)).toBe(1)
    expect(programWeek(START, '2027-01-11')).toBe(1)
    expect(programWeek(START, '2027-01-12')).toBe(2)
    expect(programWeek(START, '2027-02-01')).toBe(4)
    expect(programWeek(START, '2027-02-02')).toBe(5)
  })
  it('is not thrown off by clock changes', () => expect(programWeek('2027-03-22', '2027-03-29')).toBe(2))
  it('sets volume and RIR per phase', () => {
    expect(targetFor(1)).toMatchObject({ sets: { min: 2, max: 2 }, minRir: 3 })
    expect(targetFor(4)).toMatchObject({ sets: { min: 3, max: 3 }, minRir: 3 })
    expect(targetFor(5)).toMatchObject({ sets: { min: 3, max: 4 }, minRir: 2 })
  })
})

describe('starting', () => {
  it('leaves the weight blank', () => {
    const s = suggest(base, [], ctx)
    expect(s.action).toBe('start')
    expect(s.loadKg).toBeUndefined()
    expect(prefill(base, [], s, [])).toEqual({ loadKg: undefined })
  })
})

describe('increase', () => {
  it('adds the smallest step when every set is at the top with target RIR', () => {
    const s = suggest(base, [day(START, 60, [8, 8])], ctx)
    expect(s).toMatchObject({ action: 'increase', loadKg: 62.5, currentLoad: 60 })
    expect(s.reason).toContain('All 2 sets reached 8 reps')
  })
  it('accepts more than the top of the range', () =>
    expect(suggest(base, [day(START, 60, [10, 9], 5)], ctx).action).toBe('increase'))
  it.each([
    ['one set is short', day(START, 60, [8, 7])],
    ['RIR is too low', day(START, 60, [8, 8], 2)],
    ['RIR is missing', { date: START, sets: [{ loadKg: 60, reps: 8, rir: 3 }, { loadKg: 60, reps: 8 }] }],
    ['a set is missing', day(START, 60, [8])],
    ['loads are mixed', { date: START, sets: [{ loadKg: 60, reps: 8, rir: 3 }, { loadKg: 55, reps: 8, rir: 3 }] }],
  ])('repeats when %s', (_, past) =>
    expect(suggest(base, [past], ctx)).toMatchObject({ action: 'repeat', loadKg: 60 }))
  it('uses 2 RIR and 3 sets from week 5', () => {
    expect(suggest(base, [day('2027-02-09', 60, [8, 8, 8], 2)], late).action).toBe('increase')
    expect(suggest(base, [day('2027-02-09', 60, [8, 8], 2)], late).action).toBe('repeat')
  })
  it('judges a session by the week it was done in', () =>
    expect(suggest(base, [day('2027-01-30', 60, [8, 8, 8], 2)], { ...ctx, date: '2027-02-04' }).action).toBe('repeat'))
  it('takes assistance away from assisted sets', () => {
    const pull: Exercise = { ...base, kind: 'bodyweight' }
    expect(suggest(pull, [day(START, -10, [8, 8])], ctx).loadKg).toBe(-7.5)
    expect(suggest(pull, [day(START, 0, [8, 8])], ctx).loadKg).toBe(2.5)
  })
  it('works for holds and carries', () => {
    const hold: Exercise = { ...base, kind: 'hold', range: { min: 30, max: 60 } }
    const carry: Exercise = { ...base, kind: 'carry', range: { min: 20, max: 40 }, increment: 2 }
    expect(suggest(hold, [{ date: START, sets: [{ seconds: 60, rir: 3 }, { seconds: 60, rir: 3 }] }], ctx).loadKg).toBe(2.5)
    expect(suggest(carry, [{ date: START, sets: [{ loadKg: 24, metres: 40, rir: 3 }, { loadKg: 24, metres: 40, rir: 4 }] }], ctx).loadKg).toBe(26)
  })
})

describe('reduce', () => {
  it('waits for a second miss', () =>
    expect(suggest(base, [day('2026-12-29', 60, [6, 5]), day(START, 60, [5, 4])], ctx)).toMatchObject({ action: 'repeat', loadKg: 60 }))
  it('reduces after two misses in a row', () => {
    const s = suggest(base, [day('2026-12-29', 60, [5, 4]), day(START, 60, [5, 4])], ctx)
    expect(s).toMatchObject({ action: 'reduce', loadKg: 55 })
    expect(s.reason).toContain('8.3% less')
  })
  it('needs the misses to be consecutive', () =>
    expect(suggest(base, [day('2026-12-22', 60, [4, 4]), day('2026-12-29', 60, [6, 6]), day(START, 60, [4, 4])], ctx).action).toBe('repeat'))
  it('does not reduce again straight after a reduction', () => {
    const past = [day('2026-12-22', 60, [4, 4]), day('2026-12-29', 60, [4, 4]), day(START, 55, [4, 4])]
    expect(suggest(base, past, ctx)).toMatchObject({ action: 'repeat', loadKg: 55 })
    expect(suggest(base, [...past, day('2027-01-08', 55, [4, 4])], ctx).action).toBe('reduce')
  })
  it('stays within 5-10% whenever a step allows it', () => {
    for (let load = 2.5; load <= 250; load += 2.5) {
      const r = reducedLoad(base, load)
      if (load < 5) { expect(r).toBeUndefined(); continue }
      expect(r!.percent).toBeGreaterThanOrEqual(4.999)
      if (load >= 25) expect(r!.percent).toBeLessThanOrEqual(10.001)
      else expect(r!.loadKg).toBe(load - 2.5)
    }
  })
  it('says so when the smallest step is over 10%', () => {
    const s = suggest(base, [day('2026-12-29', 10, [4, 4]), day(START, 10, [4, 4])], ctx)
    expect(s).toMatchObject({ action: 'reduce', loadKg: 7.5 })
    expect(s.reason).toContain('25%')
  })
  it('counts bodyweight when known, otherwise takes one step', () => {
    const pull: Exercise = { ...base, kind: 'bodyweight' }
    expect(reducedLoad(pull, 0, 80)).toEqual({ loadKg: -5, percent: 6.25 })
    expect(reducedLoad(pull, 0)).toEqual({ loadKg: -2.5, percent: undefined })
  })
  it('repeats when it cannot go lighter', () => {
    const hold: Exercise = { ...base, kind: 'hold', range: { min: 30, max: 60 } }
    const miss = (date: string) => ({ date, sets: [{ seconds: 20, rir: 1 }] })
    expect(suggest(hold, [miss('2026-12-29'), miss(START)], ctx).action).toBe('repeat')
  })
})

describe('prefill', () => {
  const past = [day(START, 60, [7, 6])]
  it('follows the previous session set by set', () => {
    const s = suggest(base, past, ctx)
    expect(prefill(base, past, s, [])).toEqual({ loadKg: 60, reps: 7 })
    expect(prefill(base, past, s, [{ loadKg: 60, reps: 8 }])).toEqual({ loadKg: 60, reps: 6 })
  })
  it('keeps an overridden load for the next set', () =>
    expect(prefill(base, past, suggest(base, past, ctx), [{ loadKg: 65, reps: 5 }])).toEqual({ loadKg: 65, reps: 5 }))
  it('starts at the bottom of the range after an increase', () => {
    const top = [day(START, 60, [8, 8])]
    expect(prefill(base, top, suggest(base, top, ctx), [])).toEqual({ loadKg: 62.5, reps: 5 })
  })
  it('ignores warm-ups', () =>
    expect(prefill(base, past, suggest(base, past, ctx), [{ loadKg: 20, reps: 10, warmup: true }]).loadKg).toBe(60))
})

describe('pastSessions', () => {
  it('orders by date and drops warm-ups and the current or later sessions', () => {
    const session = (id: string, date: string, startedAt: number): Session =>
      ({ id, date, startedAt, weekday: 2, notes: '', planSnapshot: { title: '', exerciseIds: [] } })
    const set = (sessionId: string, order: number, v: SetValues): SetEntry =>
      ({ id: sessionId + order, sessionId, exerciseId: 'x', order, completedAt: 0, ...v })
    const got = pastSessions(
      [set('b', 2, { reps: 6 }), set('b', 1, { reps: 9, warmup: true }), set('a', 1, { reps: 5 }), set('c', 1, { reps: 7 }), set('d', 1, { reps: 1 })],
      [session('b', '2027-01-12', 2), session('d', '2027-02-01', 4), session('a', '2027-01-05', 1), session('c', '2027-01-19', 3)],
      { id: 'c', date: '2027-01-19', startedAt: 3 },
    )
    expect(got.map((g) => g.sets.map((s) => s.reps))).toEqual([[5], [6]])
  })
})
