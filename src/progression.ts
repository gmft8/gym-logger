/**
 * Progression rules. Everything here is a pure function: no storage, clock or UI.
 * Vocabulary: "measure" is reps, seconds or metres depending on the exercise.
 */
import { loadLabel, num } from './format'
import { blockOf, isHeavy, programWeek, rangeIn, targetFor, weekOfPast } from './liftPlan'
import { measureOf, unitOf, type Action, type Exercise, type Session, type SetEntry, type SetValues } from './model'

/** `week` is the plan week it was done in, where that was recorded. */
export interface PastSession { id?: string; date: string; week?: number; sets: SetValues[] }

/** `week` is given for a session that has already started; otherwise it follows from the dates. */
export interface ProgramContext { date: string; week?: number; programStart?: string; bodyweightKg?: number }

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
  /** Reps, seconds or metres to aim for this week. */
  range: { min: number; max: number }
  /** The session this builds on: the last one that wasn't a light week. */
  basis?: PastSession
  /** The rep range is different from that session's. */
  newRange?: boolean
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
      week: s.programWeek,
      sets: sets.filter((x) => x.sessionId === s.id && !x.warmup).sort((a, b) => a.order - b.order),
    }))
    .filter((s) => s.sets.length > 0)
}

/** The heaviest working load of a session (for assisted sets: the least assistance). */
export const topLoad = (sets: SetValues[]) => Math.max(...sets.map((s) => s.loadKg ?? 0))

const missed = (ex: Exercise, s: PastSession, min: number) => s.sets.some((x) => (x[measureOf(ex.kind)] ?? 0) < min)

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

/** Epley formula with reps in reserve added to the reps done. */
export const estimatedMax = (load: number, reps: number, rir = 0) =>
  reps + rir <= 1 ? load : load * (1 + (reps + rir) / 30)

/** About 10% lighter, in whole load steps. Bodyweight exercises and holds just get easier sets. */
export function lightLoad(ex: Exercise, load: number): number {
  if (ex.kind === 'bodyweight' || ex.kind === 'hold' || ex.increment <= 0) return load
  const next = round(load - Math.max(1, Math.round((load * 0.1) / ex.increment)) * ex.increment)
  return next > 0 ? next : load
}

/**
 * The load for a different rep range, worked out from the weakest set at the top load and rounded down to a load step.
 * Going to fewer reps it is never lighter, and at most 10% heavier. Going back to more reps it is never heavier.
 */
export function loadForRange(ex: Exercise, sets: SetValues[], reps: number, rir: number, heavier: boolean): number {
  const load = topLoad(sets)
  if (ex.increment <= 0 || load <= 0) return load
  const max = Math.min(...sets.filter((s) => (s.loadKg ?? 0) === load).map((s) => estimatedMax(load, s.reps ?? 0, s.rir)))
  const ideal = max / (1 + (reps + rir) / 30)
  const wanted = heavier ? Math.min(Math.max(ideal, load), load * 1.1) : Math.min(ideal, load)
  const next = round(load + Math.floor((wanted - load) / ex.increment + 1e-9) * ex.increment)
  return next > 0 ? next : load
}

export function suggest(ex: Exercise, past: PastSession[], ctx: ProgramContext): Suggestion {
  const week = ctx.week ?? programWeek(ctx.programStart, ctx.date)
  const now = targetFor(week)
  const weekOf = (s: PastSession) => weekOfPast(s.week, ctx.programStart, s.date)
  // Light weeks are easy on purpose, so they say nothing about progress.
  const counted = past.filter((s) => blockOf(weekOf(s)).block !== 'light')
  const last = counted.at(-1)
  const range = rangeIn(ex, week)
  const common = { sets: now.sets, rirLabel: now.rirLabel, range, basis: last }
  const unit = unitOf(ex.kind)
  const { min, max } = range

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
  const lastTime = last === past.at(-1) ? 'Last time was' : 'Before the light week it was'

  if (blockOf(week).block === 'light') {
    const light = lightLoad(ex, load)
    return {
      ...common, action: 'light', title: `Light week: ${loadLabel(ex.kind, light)}`, loadKg: light, currentLoad: load,
      reason: light < load
        ? `About 10% less than your ${label}, for 2 easy sets. Stop well before it gets hard. This week doesn't affect your progress.`
        : `The same load, for 2 easy sets. Stop well before it gets hard. This week doesn't affect your progress.`,
    }
  }

  // Changing between the usual reps and the heavier weeks: carry your strength over to the new rep range.
  const heavy = isHeavy(ex, week)
  if (heavy !== isHeavy(ex, weekOf(last))) {
    const next = loadForRange(ex, last.sets, max, now.minRir, heavy)
    const to = loadLabel(ex.kind, next)
    if (heavy) return {
      ...common, action: next > load ? 'increase' : 'repeat', newRange: true, loadKg: next, currentLoad: load, title: `Heavier weeks: ${to}`,
      reason: `${lastTime} ${label} × ${results}. ${next > load ? `Now ${min}–${max} reps, so you can lift more` : `Now ${min}–${max} reps, starting at the same weight`}.`,
    }
    return {
      ...common, action: 'repeat', newRange: true, loadKg: next, currentLoad: load, title: `Back to ${min}–${max} reps: ${to}`,
      reason: `In the heavier weeks you reached ${label} × ${results}. For more reps, that matches about ${to}.`,
    }
  }

  const repeat = (reason: string): Suggestion =>
    ({ ...common, action: 'repeat', title: `Repeat: ${label}`, reason, loadKg: load, currentLoad: load })

  // 1. Missed the bottom of the range.
  if (missed(ex, last, min)) {
    // Only a miss at the same kind of sets counts as the first of two.
    const before = counted.slice(0, -1).filter((s) => isHeavy(ex, weekOf(s)) === heavy).at(-1)
    // If the load has already come down since the earlier miss, give the lighter load a fair try.
    if (before && missed(ex, before, min) && load >= topLoad(before.sets)) {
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
    return repeat(`${lastTime} ${results}, below the minimum of ${min} ${unit}. Repeat the load; two misses in a row lead to a reduction.`)
  }

  // 2. Every set at the top of the range, judged by the target of the week it was done in.
  const then = targetFor(weekOf(last))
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
  return repeat(`${lastTime} ${results}. Aim for more ${unit === 's' ? 'time' : unit === 'm' ? 'distance' : 'reps'} until every set reaches ${max} ${unit}.`)
}

/** Values to show for the next set. RIR is left empty on purpose: it has to be your own judgement each time. */
export function prefill(ex: Exercise, past: PastSession[], suggestion: Suggestion, today: SetValues[]): SetValues {
  const m = measureOf(ex.kind)
  const working = today.filter((s) => !s.warmup)
  const { range } = suggestion
  // A light week or a new rep range starts from the bottom of the range, not from the last session's numbers.
  const previous = ex.kind === 'mobility' ? past.at(-1)?.sets : suggestion.action === 'light' || suggestion.newRange ? undefined : suggestion.basis?.sets
  const lastNow = working.at(-1)
  if (ex.kind === 'mobility') return { seconds: previous?.[0]?.seconds ?? ex.range.min }
  if (lastNow) {
    const same = previous?.[working.length]
    const value = same && (same.loadKg ?? 0) === (lastNow.loadKg ?? 0) ? same[m] : lastNow[m]
    return { loadKg: lastNow.loadKg, [m]: value }
  }
  const free = ex.kind === 'bodyweight' || ex.kind === 'hold'
  const loadKg = suggestion.loadKg ?? (free ? 0 : undefined)
  if (suggestion.action === 'start') return { loadKg }
  const same = suggestion.action === 'repeat' && previous && suggestion.loadKg === suggestion.currentLoad
  return { loadKg, [m]: same ? previous[0][m] : range.min }
}
