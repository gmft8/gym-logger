import { addDays, mondayOf } from './dates'
import type { CardioEntry, Exercise, Kind, Session, SetEntry } from './model'
import { pastSessions, topLoad } from './progression'

export interface Week { monday: string; completed: number; sets: number; cardioMin: number }

/** The last `count` weeks, oldest first. A session counts once it is marked finished. */
export function weeklySummary(sessions: Session[], sets: SetEntry[], cardio: CardioEntry[], today: string, count: number): Week[] {
  const thisMonday = mondayOf(today)
  const weeks = Array.from({ length: count }, (_, i): Week =>
    ({ monday: addDays(thisMonday, -7 * (count - 1 - i)), completed: 0, sets: 0, cardioMin: 0 }))
  const byMonday = new Map(weeks.map((w) => [w.monday, w]))
  const weekOf = new Map(sessions.map((s) => [s.id, byMonday.get(mondayOf(s.date))]))
  for (const s of sessions) { const w = weekOf.get(s.id); if (w && s.finishedAt) w.completed++ }
  for (const s of sets) { const w = weekOf.get(s.sessionId); if (w && !s.warmup) w.sets++ }
  for (const c of cardio) { const w = weekOf.get(c.sessionId); if (w) w.cardioMin += c.durationSec / 60 }
  return weeks
}

export type Metric = 'load' | 'e1rm' | 'reps' | 'seconds' | 'metres'
export const METRICS: Record<Metric, { label: string; unit: string }> = {
  load: { label: 'Top load', unit: 'kg' },
  e1rm: { label: 'Est. 1-rep max', unit: 'kg' },
  reps: { label: 'Best set', unit: 'reps' },
  seconds: { label: 'Longest set', unit: 's' },
  metres: { label: 'Longest carry', unit: 'm' },
}
export const metricsFor = (kind: Kind): Metric[] =>
  ({ weighted: ['load', 'e1rm', 'reps'], bodyweight: ['reps', 'load'], hold: ['seconds', 'load'], carry: ['load', 'metres'], mobility: ['seconds'] } as Record<Kind, Metric[]>)[kind]

/** Epley formula with reps in reserve added to the reps done. */
export const estimatedMax = (load: number, reps: number, rir = 0) =>
  reps + rir <= 1 ? load : load * (1 + (reps + rir) / 30)

export interface Point { date: string; value: number; sets: SetEntry[] }

export function exerciseSeries(ex: Exercise, metric: Metric, sessions: Session[], sets: SetEntry[]): Point[] {
  return pastSessions(sets.filter((s) => s.exerciseId === ex.id), sessions, { id: '', date: '9999-12-31' }).map((p) => ({
    date: p.date,
    sets: p.sets as SetEntry[],
    value: metric === 'load' ? topLoad(p.sets)
      : metric === 'e1rm' ? Math.max(...p.sets.map((s) => estimatedMax(s.loadKg ?? 0, s.reps ?? 0, s.rir)))
      : Math.max(...p.sets.map((s) => s[metric] ?? 0)),
  }))
}

/** Round axis ticks that enclose the data. */
export function ticks(min: number, max: number, count = 4): number[] {
  if (min === max) { const pad = Math.max(1, Math.abs(min) * 0.05); min -= pad; max += pad }
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw)!
  const out: number[] = []
  for (let v = Math.floor(min / step + 1e-9) * step; ; v += step) {
    out.push(Math.round(v * 1000) / 1000)
    if (v >= max - 1e-9) return out
  }
}
