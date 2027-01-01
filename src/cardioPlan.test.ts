import { describe, expect, it } from 'vitest'
import { MACHINE_TIPS, planPosition, slotFor, stepAt, workoutFor } from './cardioPlan'
import type { CardioEntry, CardioSlot } from './model'
import { PLAN } from './seed'

const entry = (week: number, slot: CardioSlot, completedAt: number): CardioEntry =>
  ({ id: `${completedAt}`, sessionId: 's', type: 'Peloton', intensity: 'intense', durationSec: 1800, completedAt, plan: { week, slot } })

describe('workouts', () => {
  it('builds from 30 to 45 minutes, the same on both days', () => {
    const minutes = (slot: CardioSlot) => Array.from({ length: 12 }, (_, i) => workoutFor(i + 1, slot).minutes)
    const expected = [30, 30, 33, 33, 36, 36, 39, 39, 42, 42, 45, 45]
    expect(minutes('machine')).toEqual(expected)
    expect(minutes('bike')).toEqual(expected)
  })
  it('alternates treadmill and StairMaster, with the bike on the other day', () => {
    expect([1, 3, 5, 7, 9, 11].map((w) => workoutFor(w, 'machine').machine))
      .toEqual(['Treadmill', 'StairMaster', 'Treadmill', 'StairMaster', 'Treadmill', 'StairMaster'])
    for (let w = 1; w <= 12; w++) {
      expect(workoutFor(w, 'bike').machine).toBe('Peloton')
      expect(MACHINE_TIPS[workoutFor(w, 'machine').machine]).toBeTruthy()
    }
  })
  it('spells out 10-20-30 and raises the effort from week 7', () => {
    const w = workoutFor(5, 'bike')
    expect(w.steps.slice(1, 4).map((s) => [s.phase, s.seconds])).toEqual([['easy', 30], ['moderate', 20], ['hard', 10]])
    expect(w.steps).toHaveLength(2 + 45 + 2)
    expect(workoutFor(6, 'machine').steps[1].effort).toBe('7')
    expect(workoutFor(7, 'machine').steps[1].effort).toBe('8')
  })
})

describe('position in the plan', () => {
  it('starts at week 1 and moves on only after both sessions', () => {
    expect(planPosition([])).toEqual({ week: 1, done: [] })
    expect(planPosition([entry(1, 'bike', 1)])).toEqual({ week: 1, done: ['bike'] })
    expect(planPosition([entry(1, 'bike', 1), entry(1, 'bike', 2)])).toEqual({ week: 1, done: ['bike'] })
    expect(planPosition([entry(1, 'bike', 1), entry(1, 'machine', 2)])).toEqual({ week: 2, done: [] })
  })
  it('ignores cardio outside the plan', () =>
    expect(planPosition([{ ...entry(1, 'bike', 1), plan: undefined }])).toEqual({ week: 1, done: [] }))
  it('repeats or jumps when you choose a week', () => {
    const log = [entry(1, 'bike', 1), entry(1, 'machine', 2)]
    expect(planPosition(log, { week: 1, since: 3 })).toEqual({ week: 1, done: [] })
    expect(planPosition([...log, entry(1, 'bike', 4), entry(1, 'machine', 5)], { week: 1, since: 3 }).week).toBe(2)
  })
  it('stays on week 12', () =>
    expect(planPosition([entry(12, 'bike', 4), entry(12, 'machine', 5)], { week: 12, since: 3 }).week).toBe(12))
})

it('picks the session for the day, or the one still missing', () => {
  expect(slotFor(1, PLAN, [])).toBe('machine')
  expect(slotFor(3, PLAN, [])).toBe('bike')
  expect(slotFor(1, PLAN, ['machine'])).toBe('bike')
  expect(slotFor(3, PLAN, ['bike'])).toBe('machine')
})

it('finds the running step', () => {
  const { steps } = workoutFor(1, 'machine')
  expect(stepAt(steps, 0)).toEqual({ index: 0, into: 0, left: 420 })
  expect(stepAt(steps, 420)).toMatchObject({ index: 1, left: 60 })
  expect(stepAt(steps, 1799)).toMatchObject({ index: 13, left: 1 })
  expect(stepAt(steps, 1800)).toBeUndefined()
})
