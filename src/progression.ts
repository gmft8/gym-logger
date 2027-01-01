/**
 * Progression rules. Everything here is a pure function: no storage, clock or UI.
 * Vocabulary: "measure" is reps, seconds or metres depending on the exercise.
 */
import { daysBetween } from './dates'
import { loadLabel, num } from './format'
import { measureOf, unitOf, type Action, type Exercise, type Session, type SetEntry, type SetValues } from './model'

export interface PastSession { id?: string; date: string; sets: SetValues[] }

export interface ProgramContext { date: string; programStart?: string; bodyweightKg?: number }

export interface Target { sets: { min: number; max: number }; minRir: number; rirLabel: string }

export interface Suggestion {
  action: Action
  title: string
  reason: string
  /** Load to use now; undefined when you have to choose it yourself. */
  loadKg?: number
  /** Load used last time. */
  currentLoad?: number
  sets: { min: number; max: number }
  rirLabel: string
}

export function programWeek(programStart: string | undefined, date: string): number {
  if (!programStart) return 1
  return Math.max(1, Math.floor(daysBetween(programStart, date) / 7) + 1)
}

/** Weeks 1-2: 2 sets. Weeks 3-4: 3 sets. From week 5: 3-4 sets, closer to failure. */
export function targetFor(week: number): Target {
  if (week <= 2) return { sets: { min: 2, max: 2 }, minRir: 3, rirLabel: '3–4' }
  if (week <= 4) return { sets: { min: 3, max: 3 }, minRir: 3, rirLabel: '3–4' }
  return { sets: { min: 3, max: 4 }, minRir: 2, rirLabel: '2' }
}

/** Working sets grouped by session, oldest first, only from before the given session. */
export function pastSessions(
  sets: SetEntry[], sessions: Session[], current: { id: string; date: string; startedAt?: number },
): PastSession[] {
  const start = current.startedAt ?? Infinity
  return sessions
    .filter((s) => s.id !== current.id && (s.date < current.date || (s.date === current.date && s.startedAt < start)))
    .sort((a, b) => (a.date === b.date ? a.startedAt - b.startedAt : a.date < b.date ? -1 : 1))
    .map((s) => ({
      id: s.id,
      date: s.date,
      sets: sets.filter((x) => x.sessionId === s.id && !x.warmup).sort((a, b) => a.order - b.order),
    }))
    .filter((s) => s.sets.length > 0)
}

/** The heaviest working load of a session (for assisted sets: the least assistance). */
export const topLoad = (sets: SetValues[]) => Math.max(...sets.map((s) => s.loadKg ?? 0))

const missed = (ex: Exercise, s: PastSession) => s.sets.some((x) => (x[measureOf(ex.kind)] ?? 0) < ex.range.min)

const round = (n: number) => Math.round(n * 1000) / 1000

/**
 * A 5-10% reduction, in whole load steps. When one step is already more than 10%, it is one step.
 * Bodyweight exercises use bodyweight plus load as the base. Returns undefined if it can't go lighter.
 */
export function reducedLoad(ex: Exercise, load: number, bodyweightKg?: number):
  { loadKg: number; percent?: number } | undefined {
  const step = ex.increment
  if (step <= 0) return undefined
  const body = ex.kind === 'bodyweight'
  const base = body ? (bodyweightKg ? bodyweightKg + load : undefined) : load
  if (base !== undefined && base <= 0) return undefined
  const steps = base === undefined ? 1 : Math.max(1, Math.ceil((base * 0.05) / step - 1e-9))
  let next = round(load - steps * step)
  if (!body && next <= 0) {
    if (ex.kind !== 'hold') return undefined
    next = 0
  }
  return { loadKg: next, percent: base === undefined ? undefined : ((load - next) / base) * 100 }
}

export function suggest(ex: Exercise, past: PastSession[], ctx: ProgramContext): Suggestion {
  const now = targetFor(programWeek(ctx.programStart, ctx.date))
  const common = { sets: now.sets, rirLabel: now.rirLabel }
  const last = past.at(-1)
  const unit = unitOf(ex.kind)
  const { min, max } = ex.range

  if (!last) {
    return {
      ...common, action: 'start',
      title: ex.kind === 'bodyweight' || ex.kind === 'hold' ? 'First session' : 'Choose your starting weight',
      reason: `There is no earlier result. Pick a load you could do for ${min}–${max} ${unit} with ${now.rirLabel} in reserve.`,
    }
  }

  const m = measureOf(ex.kind)
  const load = topLoad(last.sets)
  const label = loadLabel(ex.kind, load)
  const results = last.sets.map((s) => s[m] ?? 0).join(', ')
  const repeat = (reason: string): Suggestion =>
    ({ ...common, action: 'repeat', title: `Repeat: ${label}`, reason, loadKg: load, currentLoad: load })

  // 1. Missed the bottom of the range.
  if (missed(ex, last)) {
    const before = past.at(-2)
    // If the load has already come down since the earlier miss, give the lighter load a fair try.
    if (before && missed(ex, before) && load >= topLoad(before.sets)) {
      const reduced = reducedLoad(ex, load, ctx.bodyweightKg)
      if (!reduced) {
        return repeat(`You missed ${min} ${unit} in two sessions in a row, but this is already the lightest load. Repeat it, or swap to an easier variation.`)
      }
      const pct = reduced.percent
      const size = pct === undefined
        ? 'This is one load step; add your bodyweight in Data to get a 5–10% reduction.'
        : pct > 10.05
          ? `Your smallest load step makes this ${Math.round(pct)}%, more than the usual 5–10%.`
          : pct < 4.95
            ? `That removes all the added load (${Math.round(pct)}%).`
            : `That is ${num(Math.round(pct * 10) / 10)}% less${ex.kind === 'bodyweight' ? ' in total, counting bodyweight' : ''}.`
      return {
        ...common, action: 'reduce', title: `Reduce to ${loadLabel(ex.kind, reduced.loadKg)}`,
        reason: `You missed ${min} ${unit} in two sessions in a row (last time ${results}). ${size}`,
        loadKg: reduced.loadKg, currentLoad: load,
      }
    }
    return repeat(`Last time was ${results}, below the minimum of ${min} ${unit}. Repeat the load; two misses in a row lead to a reduction.`)
  }

  // 2. Every set at the top of the range, judged by the target of the week it was done in.
  const then = targetFor(programWeek(ctx.programStart, last.date))
  if (last.sets.every((s) => (s[m] ?? 0) >= max)) {
    if (last.sets.some((s) => (s.loadKg ?? 0) !== load))
      return repeat(`Every set reached ${max} ${unit}, but not all at ${label}. Do them all at this load first.`)
    if (last.sets.length < then.sets.min)
      return repeat(`You reached ${max} ${unit}, but logged ${last.sets.length} of ${then.sets.min} sets. Complete all sets first.`)
    if (last.sets.some((s) => s.rir === undefined))
      return repeat(`Every set reached ${max} ${unit}, but some have no RIR. Log RIR on every set to get an increase.`)
    if (last.sets.some((s) => s.rir! < then.minRir))
      return repeat(`Every set reached ${max} ${unit}, but with less than ${then.minRir} RIR. Repeat until it feels easier.`)
    if (ex.increment <= 0) return repeat(`Every set reached ${max} ${unit}. No load step is set for this exercise.`)
    const next = round(load + ex.increment)
    return {
      ...common, action: 'increase', title: `Increase to ${loadLabel(ex.kind, next)}`,
      reason: `All ${last.sets.length} sets reached ${max} ${unit} with at least ${then.minRir} RIR. This is your smallest step, ${num(ex.increment)} kg.`,
      loadKg: next, currentLoad: load,
    }
  }

  // 3. In between.
  return repeat(`Last time was ${results}. Aim for more ${unit === 's' ? 'time' : unit === 'm' ? 'distance' : 'reps'} until every set reaches ${max} ${unit}.`)
}

/** Values to show for the next set. RIR is left empty on purpose: it has to be your own judgement each time. */
export function prefill(ex: Exercise, past: PastSession[], suggestion: Suggestion, today: SetValues[]): SetValues {
  const m = measureOf(ex.kind)
  const working = today.filter((s) => !s.warmup)
  const previous = past.at(-1)?.sets
  const lastNow = working.at(-1)
  if (ex.kind === 'mobility') return { seconds: previous?.[0]?.seconds ?? ex.range.min }
  if (lastNow) {
    const same = previous?.[working.length]
    const value = same && (same.loadKg ?? 0) === (lastNow.loadKg ?? 0) ? same[m] : lastNow[m]
    return { loadKg: lastNow.loadKg, [m]: value }
  }
  const free = ex.kind === 'bodyweight' || ex.kind === 'hold'
  const loadKg = suggestion.loadKg ?? (free ? 0 : undefined)
  if (!previous) return { loadKg }
  return { loadKg, [m]: suggestion.action === 'repeat' ? previous[0][m] : ex.range.min }
}
