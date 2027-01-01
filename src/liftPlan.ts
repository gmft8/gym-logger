/** The 12-week weights plan: ease in, build, light week, heavier, light week, and round again. Pure data and functions. */
import { addDays, daysBetween } from './dates'
import type { Exercise } from './model'

export const LIFT_WEEKS = 12
export type Block = 'ease' | 'build' | 'light' | 'heavy'
export interface Target { sets: { min: number; max: number }; minRir: number; rirLabel: string }

export const BLOCKS: { block: Block; from: number; to: number; name: string; about: string }[] = [
  { block: 'ease', from: 1, to: 4, name: 'Ease in', about: '2 sets, then 3 from week 3, with 3–4 in reserve.' },
  { block: 'build', from: 5, to: 7, name: 'Build', about: '3–4 sets with 2 in reserve.' },
  { block: 'light', from: 8, to: 8, name: 'Light week', about: '2 easy sets, about 10% lighter, to recover.' },
  { block: 'heavy', from: 9, to: 11, name: 'Heavier', about: 'Main lifts go up in weight for 3–5 reps. The rest carries on as in Build.' },
  { block: 'light', from: 12, to: 12, name: 'Light week', about: 'Recover, then start again from your new weights.' },
]

/** Weeks since the start, counting on past 12: week 13 is week 1 of the second round. */
export function programWeek(programStart: string | undefined, date: string): number {
  if (!programStart) return 1
  return Math.max(1, Math.floor(daysBetween(programStart, date) / 7) + 1)
}
export const weekInRound = (week: number) => ((week - 1) % LIFT_WEEKS) + 1
export const roundOf = (week: number) => Math.ceil(week / LIFT_WEEKS)
export const blockOf = (week: number) => BLOCKS.find((b) => weekInRound(week) <= b.to)!

/**
 * Sessions logged before this plan existed have no week of their own. They were all done as ease-in or build,
 * so they are never taken for a light or heavier week.
 */
export const weekOfPast = (stored: number | undefined, programStart: string | undefined, date: string) =>
  stored ?? Math.min(7, programWeek(programStart, date))

/** The new "week 1" date that makes today part of the chosen week of this round, keeping the day weeks start on. */
export function startForWeek(programStart: string | undefined, today: string, chosen: number): string {
  const week = programWeek(programStart, today)
  // A start date in the future also counts as week 1, so begin from today instead.
  const from = programStart && programStart <= today ? programStart : today
  return addDays(from, 7 * (weekInRound(week) - chosen))
}

/** The date a week of the current round begins. */
export const weekBegins = (programStart: string, today: string, week: number) =>
  addDays(programStart, 7 * ((roundOf(programWeek(programStart, today)) - 1) * LIFT_WEEKS + week - 1))

export function targetFor(week: number): Target {
  const w = weekInRound(week)
  switch (blockOf(week).block) {
    // Two sets are for coming back after a break; later rounds start at three.
    case 'ease': return w <= 2 && roundOf(week) === 1
      ? { sets: { min: 2, max: 2 }, minRir: 3, rirLabel: '3–4' }
      : { sets: { min: 3, max: 3 }, minRir: 3, rirLabel: '3–4' }
    case 'light': return { sets: { min: 2, max: 2 }, minRir: 4, rirLabel: '4 or more' }
    default: return { sets: { min: 3, max: 4 }, minRir: 2, rirLabel: '2' }
  }
}

const MAIN_LIFTS = new Set(['squat', 'bench-press', 'overhead-press', 'trap-bar-deadlift'])
export const HEAVY_RANGE = { min: 3, max: 5 }
/** Whether an exercise goes to heavier sets of fewer reps in weeks 9-11. Your own choice wins over the built-in list. */
export const goesHeavy = (ex: Exercise) => ex.kind === 'weighted' && (ex.heavy ?? MAIN_LIFTS.has(ex.id))
export const isHeavy = (ex: Exercise, week: number) => blockOf(week).block === 'heavy' && goesHeavy(ex)
export const rangeIn = (ex: Exercise, week: number) => (isHeavy(ex, week) ? HEAVY_RANGE : ex.range)
