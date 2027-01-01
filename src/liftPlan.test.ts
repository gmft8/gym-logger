import { describe, expect, it } from 'vitest'
import { personalBests } from './awards'
import { addDays } from './dates'
import { BLOCKS, blockOf, LIFT_WEEKS, programWeek, roundOf, startForWeek, targetFor, weekBegins, weekInRound, weekOfPast } from './liftPlan'
import type { Exercise, Session, SetEntry } from './model'
import { lightLoad, prefill, suggest, type PastSession } from './progression'

const START = '2027-01-05'
const inWeek = (week: number) => addDays(START, (week - 1) * 7)
const at = (week: number) => ({ date: inWeek(week), programStart: START })
const squat: Exercise = {
  id: 'squat', name: 'Squat', group: 'lower', kind: 'weighted', perSide: false, range: { min: 5, max: 8 }, increment: 2.5, restSec: 60, archived: false,
}
const calf: Exercise = { ...squat, id: 'calf-raise', range: { min: 10, max: 15 } }
const done = (week: number, load: number, reps: number[], rir = 2): PastSession =>
  ({ date: inWeek(week), week, sets: reps.map((r) => ({ loadKg: load, reps: r, rir })) })

describe('the plan', () => {
  it('covers weeks 1 to 12 without gaps', () => {
    expect(BLOCKS[0].from).toBe(1)
    BLOCKS.slice(1).forEach((b, i) => expect(b.from).toBe(BLOCKS[i].to + 1))
    expect(BLOCKS.at(-1)!.to).toBe(LIFT_WEEKS)
  })
  it('goes round again, starting at 3 sets instead of 2', () => {
    expect([12, 13, 24, 25].map(weekInRound)).toEqual([12, 1, 12, 1])
    expect([12, 13].map(roundOf)).toEqual([1, 2])
    expect(targetFor(1).sets.min).toBe(2)
    expect(targetFor(13)).toMatchObject({ sets: { min: 3 }, minRir: 3 })
  })
  it('has light weeks at 8 and 12', () =>
    expect(Array.from({ length: 12 }, (_, i) => i + 1).filter((w) => blockOf(w).block === 'light')).toEqual([8, 12]))
  it('never takes sessions from before the plan for light or heavier ones', () => {
    expect(weekOfPast(undefined, START, inWeek(9))).toBe(7)
    expect(weekOfPast(undefined, START, inWeek(3))).toBe(3)
    expect(weekOfPast(9, START, inWeek(3))).toBe(9)
  })
  it('dates each week in the current round', () => {
    expect(weekBegins(START, inWeek(7), 1)).toBe(START)
    expect(weekBegins(START, inWeek(7), 8)).toBe(inWeek(8))
    expect(weekBegins(START, inWeek(14), 8)).toBe(inWeek(20))
  })
  it('choosing a week lands in it, in the same round', () => {
    for (const today of [START, addDays(START, 24), addDays(START, 7 * 14 + 3)]) for (let w = 1; w <= 12; w++) {
      const week = programWeek(startForWeek(START, today, w), today)
      expect(weekInRound(week)).toBe(w)
      expect(roundOf(week)).toBe(roundOf(programWeek(START, today)))
    }
    expect(programWeek(startForWeek(undefined, START, 5), START)).toBe(5)
    expect(programWeek(startForWeek('2027-06-01', START, 5), START)).toBe(5)
  })
})

describe('light week', () => {
  it('takes about 10% off, in whole steps', () => {
    expect(suggest(squat, [done(7, 80, [8, 8, 8])], at(8))).toMatchObject({ action: 'light', loadKg: 72.5, sets: { min: 2, max: 2 }, range: { min: 5, max: 8 } })
    expect(lightLoad({ ...squat, increment: 1 }, 6)).toBe(5)
    expect(lightLoad(squat, 2.5)).toBe(2.5)
    expect(lightLoad({ ...squat, kind: 'bodyweight' }, -10)).toBe(-10)
  })
  it('starts at the bottom of the range', () => {
    const past = [done(7, 80, [8, 8, 8])], s = suggest(squat, past, at(8))
    expect(prefill(squat, past, s, [])).toEqual({ loadKg: 72.5, reps: 5 })
  })
  it('does not count for or against progress', () => {
    expect(suggest(calf, [done(7, 40, [15, 15, 15]), done(8, 35, [10, 10], 5)], at(9))).toMatchObject({ action: 'increase', loadKg: 42.5 })
    const s = suggest(calf, [done(7, 40, [12, 12, 11]), done(8, 35, [6, 6], 5)], at(9))
    expect(s).toMatchObject({ action: 'repeat', loadKg: 40 })
    expect(s.reason).toContain('Before the light week it was 12, 12, 11')
  })
  it('keeps two misses in a row in a row', () =>
    expect(suggest(calf, [done(6, 40, [9, 8, 8]), done(7, 40, [9, 8, 8]), done(8, 35, [10, 10])], at(9)).action).toBe('reduce'))
})

describe('heavier weeks', () => {
  const light = done(8, 72.5, [5, 5], 5)
  it('moves main lifts to 3-5 reps at a matching load', () => {
    const past = [done(7, 80, [8, 8, 8]), light], s = suggest(squat, past, at(9))
    expect(s).toMatchObject({ action: 'increase', loadKg: 85, currentLoad: 80, range: { min: 3, max: 5 } })
    expect(prefill(squat, past, s, [])).toEqual({ loadKg: 85, reps: 3 })
  })
  it('is never lighter than before, nor more than 10% heavier', () => {
    expect(suggest(squat, [done(7, 80, [4, 4, 3], 0)], at(9))).toMatchObject({ action: 'repeat', loadKg: 80 })
    expect(suggest({ ...squat, range: { min: 8, max: 12 } }, [done(7, 80, [12, 12, 12], 5)], at(9)).loadKg).toBe(87.5)
  })
  it('does not carry old rep numbers into the new range', () => {
    const past = [done(7, 80, [6, 6, 6], 0)], s = suggest(squat, past, at(9))
    expect(s.loadKg).toBe(80)
    expect(prefill(squat, past, s, [])).toEqual({ loadKg: 80, reps: 3 })
    expect(prefill(squat, past, s, [{ loadKg: 80, reps: 4 }])).toEqual({ loadKg: 80, reps: 4 })
  })
  it('then progresses on 3-5 reps', () => {
    const past = [done(7, 80, [8, 8, 8]), light, done(9, 85, [5, 5, 5])]
    expect(suggest(squat, past, at(10))).toMatchObject({ action: 'increase', loadKg: 87.5 })
    expect(suggest(squat, [...past, done(10, 87.5, [4, 4, 3])], at(11))).toMatchObject({ action: 'repeat', loadKg: 87.5 })
    expect(suggest(squat, [done(7, 85, [4, 4, 4]), done(9, 85, [2, 2, 2])], at(10)).action).toBe('repeat')
  })
  it('leaves other exercises alone, and follows your own choice', () => {
    expect(suggest(calf, [done(7, 40, [12, 12, 12])], at(9)).range).toEqual({ min: 10, max: 15 })
    expect(suggest({ ...calf, heavy: true }, [], at(9)).range).toEqual({ min: 3, max: 5 })
    expect(suggest({ ...squat, heavy: false }, [], at(9)).range).toEqual({ min: 5, max: 8 })
  })
  it('goes back to the usual reps at a matching load in the next round', () => {
    const past = [done(7, 80, [8, 8, 8]), done(11, 90, [5, 5, 5]), done(12, 80, [5, 5], 5)]
    const s = suggest(squat, past, at(13))
    expect(s).toMatchObject({ action: 'repeat', loadKg: 80, currentLoad: 90, range: { min: 5, max: 8 } })
    expect(s.title).toBe('Back to 5–8 reps: 80 kg')
    expect(prefill(squat, past, s, [])).toEqual({ loadKg: 80, reps: 5 })
  })
  it('counts a heavier triple as a personal best', () => {
    const sessions = [7, 9].map((w): Session => ({ id: `${w}`, date: inWeek(w), weekday: 2, startedAt: w, notes: '', planSnapshot: { title: '', exerciseIds: [] }, programWeek: w }))
    const sets = [{ loadKg: 80, reps: 8 }, { loadKg: 90, reps: 3 }].map((v, i): SetEntry =>
      ({ ...v, id: `${i}`, sessionId: sessions[i].id, exerciseId: 'squat', order: 1, completedAt: 0 }))
    expect(personalBests([squat], sessions, sets)).toMatchObject([{ load: 90, amount: 3 }])
  })
})
