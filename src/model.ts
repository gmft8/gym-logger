export type Kind = 'weighted' | 'bodyweight' | 'hold' | 'carry' | 'mobility'
export type Intensity = 'intense' | 'zone2'

export interface Exercise {
  id: string
  name: string
  kind: Kind
  perSide: boolean
  /** Reps, seconds (hold, mobility) or metres (carry). */
  range: { min: number; max: number }
  /** Smallest available load step, kg. */
  increment: number
  restSec: number
  archived: boolean
}

export interface PlanDay {
  /** 1 = Monday … 7 = Sunday */
  weekday: number
  title: string
  isRest: boolean
  exerciseIds: string[]
  cardio?: Intensity
}

export interface PlanSnapshot {
  title: string
  exerciseIds: string[]
  cardio?: Intensity
}

export interface Session {
  /** `${date}-${weekday of the plan day}`: one session per workout per date. */
  id: string
  date: string
  weekday: number
  startedAt: number
  finishedAt?: number
  notes: string
  planSnapshot: PlanSnapshot
}

/** What you type for one set. */
export interface SetValues {
  /** Negative = assisted. */
  loadKg?: number
  reps?: number
  seconds?: number
  metres?: number
  rir?: number
  warmup?: boolean
  notes?: string
}

export interface SetEntry extends SetValues {
  id: string
  sessionId: string
  exerciseId: string
  order: number
  completedAt: number
}

export interface CardioValues {
  type: string
  intensity: Intensity
  durationSec: number
  distanceKm?: number
  avgHr?: number
  effort?: number
  notes?: string
}

export interface CardioEntry extends CardioValues {
  id: string
  sessionId: string
  completedAt: number
}

export type Action = 'start' | 'increase' | 'repeat' | 'reduce'

/** The suggestion you were shown and the load you actually chose. */
export interface Decision {
  /** `${sessionId}:${exerciseId}` */
  id: string
  sessionId: string
  exerciseId: string
  action: Action
  suggestedLoad?: number
  reason: string
  chosenLoad?: number
}

export interface Settings {
  id: 'settings'
  programStart?: string
  bodyweightKg?: number
  lastBackupAt?: number
}

export const measureOf = (kind: Kind): 'reps' | 'seconds' | 'metres' =>
  kind === 'carry' ? 'metres' : kind === 'hold' || kind === 'mobility' ? 'seconds' : 'reps'

export const unitOf = (kind: Kind) =>
  ({ reps: 'reps', seconds: 's', metres: 'm' })[measureOf(kind)]
