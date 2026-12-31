/** Streaks and medals. Pure functions of the log, so edits, deletions and restores are always reflected. */
import { addDays, mondayOf } from './dates'
import { measureOf, type CardioEntry, type Exercise, type Session, type SetEntry } from './model'
import { pastSessions } from './progression'

export const DEFAULT_WEEKLY_GOAL = 4

/** A total that only ever goes up, and the session date on which it reached each value. */
type Timeline = { date: string; value: number }[]

export interface Streak {
  current: number
  best: number
  /** Finished sessions this week. */
  thisWeek: number
  goal: number
}

/** Finished-session dates per week (Monday), in order. */
function weeksOf(sessions: Session[]) {
  const weeks = new Map<string, string[]>()
  for (const date of sessions.filter((s) => s.finishedAt).map((s) => s.date).sort()) {
    const monday = mondayOf(date)
    weeks.set(monday, [...(weeks.get(monday) ?? []), date])
  }
  return weeks
}

/** Weeks in a row that met the goal. The current week can add to a streak but can't break it until it is over. */
function streakRun(sessions: Session[], goal: number, today: string) {
  const weeks = weeksOf(sessions)
  const first = [...weeks.keys()][0]
  const thisMonday = mondayOf(today)
  const timeline: Timeline = []
  let run = 0, best = 0
  for (let m = first; m && m <= thisMonday; m = addDays(m, 7)) {
    const met = weeks.get(m)?.[goal - 1]
    if (met) {
      run++
      if (run > best) { best = run; timeline.push({ date: met, value: best }) }
    } else if (m !== thisMonday) run = 0
  }
  return { current: run, best, timeline, thisWeek: weeks.get(thisMonday)?.length ?? 0 }
}

export function streak(sessions: Session[], goal: number, today: string): Streak {
  const { current, best, thisWeek } = streakRun(sessions, goal, today)
  return { current, best, thisWeek, goal }
}

/**
 * Dates of personal bests, one per exercise per session. A best is a heavier load than ever before, for at least
 * the bottom of the rep range. For bodyweight and holds, more reps or time at the same load counts too.
 * The first session sets the baseline.
 */
export function personalBests(exercises: Exercise[], sessions: Session[], sets: SetEntry[]): string[] {
  const dates: string[] = []
  for (const ex of exercises) {
    if (ex.kind === 'mobility') continue
    const m = measureOf(ex.kind)
    const countsMeasure = ex.kind === 'bodyweight' || ex.kind === 'hold'
    let best: { load: number; amount: number } | undefined
    for (const past of pastSessions(sets.filter((s) => s.exerciseId === ex.id), sessions, { id: '', date: '9999-12-31' })) {
      const beats = (a: { load: number; amount: number }, b: typeof best) =>
        !b || a.load > b.load || (countsMeasure && a.load === b.load && a.amount > b.amount)
      let top: typeof best
      for (const s of past.sets) {
        const x = { load: s.loadKg ?? 0, amount: s[m] ?? 0 }
        if (x.amount >= ex.range.min && beats(x, top)) top = x
      }
      if (!top || !beats(top, best)) continue
      if (best) dates.push(past.date)
      best = top
    }
  }
  return dates.sort()
}

export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum'] as const
export type Tier = (typeof TIERS)[number]

export interface Medal {
  id: string
  name: string
  /** What is counted, e.g. "sessions finished". */
  unit: string
  value: number
  /** Highest tier earned. */
  tier?: Tier
  next?: { tier: Tier; at: number }
  tiers: { tier: Tier; at: number; earned?: string }[]
}

const running = (items: { date: string; amount: number }[]): Timeline => {
  let value = 0
  return [...items].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((i) => ({ date: i.date, value: (value += i.amount) }))
}

function medal(id: string, name: string, unit: string, levels: number[], timeline: Timeline): Medal {
  const tiers = TIERS.map((tier, i) =>
    ({ tier, at: levels[i], earned: timeline.find((t) => t.value >= levels[i] - 1e-9)?.date }))
  const next = tiers.find((t) => !t.earned)
  return {
    id, name, unit, tiers, value: timeline.at(-1)?.value ?? 0,
    tier: tiers.filter((t) => t.earned).at(-1)?.tier, next: next && { tier: next.tier, at: next.at },
  }
}

export function medals(d: {
  sessions: Session[]; sets: SetEntry[]; cardio: CardioEntry[]; exercises: Exercise[]
  goal: number; planned: number; today: string
}): Medal[] {
  const dateOf = new Map(d.sessions.map((s) => [s.id, s.date]))
  const one = (date: string) => ({ date, amount: 1 })
  const carries = new Set(d.exercises.filter((e) => e.kind === 'carry').map((e) => e.id))
  const perfect = [...weeksOf(d.sessions).values()].filter((w) => d.planned > 0 && w.length >= d.planned).map((w) => w[d.planned - 1])
  return [
    medal('sessions', 'Showing up', 'sessions finished', [5, 25, 100, 250],
      running(d.sessions.filter((s) => s.finishedAt).map((s) => one(s.date)))),
    medal('streak', 'On a roll', 'weeks in a row', [3, 8, 20, 52], streakRun(d.sessions, d.goal, d.today).timeline),
    medal('perfect', 'Full house', 'weeks with every session', [1, 5, 15, 40], running(perfect.map(one))),
    medal('bests', 'Stronger', 'personal bests', [5, 25, 75, 200], running(personalBests(d.exercises, d.sessions, d.sets).map(one))),
    medal('cardio', 'Engine', 'hours of cardio', [5, 25, 100, 250],
      running(d.cardio.map((c) => ({ date: dateOf.get(c.sessionId) ?? '', amount: c.durationSec / 3600 })))),
    medal('carries', 'Heavy hauler', 'km carried', [1, 3, 10, 25],
      running(d.sets.filter((s) => carries.has(s.exerciseId) && !s.warmup)
        .map((s) => ({ date: dateOf.get(s.sessionId) ?? '', amount: (s.metres ?? 0) / 1000 })))),
  ]
}
