/** The 12-week cardio plan, from 30 to 45 minutes. Pure data and functions. */
import type { CardioEntry, CardioSlot, PlanDay } from './model'

export type Phase = 'warmup' | 'easy' | 'moderate' | 'steady' | 'hard' | 'cooldown'
export interface Step { phase: Phase; seconds: number; effort: string }
export interface Workout { machine: string; title: string; steps: Step[]; minutes: number }

export const PLAN_WEEKS = 12
export const PHASE_LABEL: Record<Phase, string> = {
  warmup: 'Warm up', easy: 'Easy', moderate: 'Moderate', steady: 'Steady', hard: 'Hard', cooldown: 'Cool down',
}
export const MACHINE_TIPS: Record<string, string> = {
  Treadmill: 'Easy: 5 km/h at 1%. Hard: 5–5.5 km/h at 6–8% incline.',
  StairMaster: 'Easy: level 3–4. Hard: level 6–8, hands off the rails if you can.',
  Peloton: 'Keep 80–90 rpm. Easy: resistance 25–35. Hard: 40–50.',
}

type Spec = { machine: string; warm: number; cool: number } &
  ({ reps: number; on: number; off: number; phase?: 'steady' } | { blocks: number })

const TABLE: Record<CardioSlot, Spec>[] = [
  { machine: { machine: 'Treadmill', warm: 7, reps: 6, on: 1, off: 2, cool: 5 },
    bike: { machine: 'Peloton', warm: 7, reps: 3, on: 4, off: 2, cool: 5, phase: 'steady' } },
  { machine: { machine: 'StairMaster', warm: 7, reps: 7, on: 1, off: 2, cool: 5 },
    bike: { machine: 'Peloton', warm: 8, reps: 10, on: 1, off: 1, cool: 5 } },
  { machine: { machine: 'Treadmill', warm: 10, reps: 5, on: 2, off: 2, cool: 6 },
    bike: { machine: 'Peloton', warm: 10, blocks: 3, cool: 7 } },
  { machine: { machine: 'StairMaster', warm: 8, reps: 5, on: 3, off: 2, cool: 6 },
    bike: { machine: 'Peloton', warm: 10, reps: 3, on: 4, off: 3, cool: 8 } },
  { machine: { machine: 'Treadmill', warm: 7, reps: 6, on: 3, off: 2, cool: 5 },
    bike: { machine: 'Peloton', warm: 10, reps: 4, on: 4, off: 3, cool: 4 } },
  { machine: { machine: 'StairMaster', warm: 10, reps: 6, on: 3, off: 2, cool: 5 },
    bike: { machine: 'Peloton', warm: 10, reps: 4, on: 4, off: 3, cool: 7 } },
]

/** Each row of the table lasts two weeks. */
export function workoutFor(week: number, slot: CardioSlot): Workout {
  const w = Math.min(PLAN_WEEKS, Math.max(1, week))
  const spec = TABLE[Math.ceil(w / 2) - 1][slot]
  const hard = w <= 6 ? '7' : '8'
  const step = (phase: Phase, seconds: number): Step =>
    ({ phase, seconds, effort: phase === 'hard' ? hard : phase === 'steady' ? '6' : phase === 'moderate' ? '5' : '3–4' })
  const main: Step[] = []
  let title: string
  if ('blocks' in spec) {
    title = `10-20-30: ${spec.blocks} blocks of 5 min`
    for (let b = 0; b < spec.blocks; b++) {
      if (b > 0) main.push(step('easy', 120))
      for (let i = 0; i < 5; i++) main.push(step('easy', 30), step('moderate', 20), step('hard', 10))
    }
  } else {
    const phase = spec.phase ?? 'hard'
    title = `${spec.reps} × (${spec.on} min ${phase} / ${spec.off} easy)`
    for (let i = 0; i < spec.reps; i++) main.push(step(phase, spec.on * 60), step('easy', spec.off * 60))
  }
  const steps = [step('warmup', spec.warm * 60), ...main, step('cooldown', spec.cool * 60)]
  return { machine: spec.machine, title, steps, minutes: steps.reduce((t, s) => t + s.seconds, 0) / 60 }
}

export interface PlanPosition { week: number; done: CardioSlot[] }

/**
 * Where you are: a week is complete once both of its sessions are logged, however long that takes.
 * Choosing a week by hand starts counting again from that moment.
 */
export function planPosition(entries: CardioEntry[], chosen?: { week: number; since: number }): PlanPosition {
  let week = chosen?.week ?? 1
  let done = new Set<CardioSlot>()
  const counted = entries.filter((e) => e.plan && e.completedAt > (chosen?.since ?? 0)).sort((a, b) => a.completedAt - b.completedAt)
  for (const e of counted) {
    if (e.plan!.week !== week) continue
    done.add(e.plan!.slot)
    if (done.size === 2 && week < PLAN_WEEKS) { week++; done = new Set() }
  }
  return { week, done: [...done] }
}

/** First intense day of the week: treadmill or StairMaster. Second: bike. If that one is done, the other. */
export function slotFor(weekday: number, days: PlanDay[], done: CardioSlot[]): CardioSlot {
  const intense = days.filter((d) => !d.isRest && d.cardio === 'intense').map((d) => d.weekday).sort((a, b) => a - b)
  const own: CardioSlot = intense.indexOf(weekday) % 2 === 1 ? 'bike' : 'machine'
  const other: CardioSlot = own === 'bike' ? 'machine' : 'bike'
  return done.includes(own) && !done.includes(other) ? other : own
}

/** The step running after `elapsed` seconds, or undefined once the workout is over. */
export function stepAt(steps: Step[], elapsed: number): { index: number; into: number; left: number } | undefined {
  let start = 0
  for (let index = 0; index < steps.length; index++) {
    const end = start + steps[index].seconds
    if (elapsed < end) return { index, into: Math.max(0, elapsed - start), left: end - elapsed }
    start = end
  }
}
