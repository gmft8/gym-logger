export type Kind = 'weighted' | 'bodyweight' | 'hold' | 'carry' | 'mobility'
export type Intensity = 'intense' | 'zone2'

export type Group = 'push' | 'pull' | 'lower' | 'core' | 'mobility' | 'other'

/** Display order. 'other' only holds exercises that have not been given a group. */
export const GROUPS: { value: Group; label: string }[] = [
  { value: 'push', label: 'Push' },
  { value: 'pull', label: 'Pull' },
  { value: 'lower', label: 'Lower body' },
  { value: 'core', label: 'Core and carries' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'other', label: 'No group yet' },
]

export interface Exercise {
  id: string
  name: string
  group: Group
  kind: Kind
  perSide: boolean
  /** Reps, seconds (hold, mobility) or metres (carry). */
  range: { min: number; max: number }
  /** Smallest available load step, kg. */
  increment: number
  restSec: number
  archived: boolean
  /** Heavier sets of fewer reps in weeks 9-11. Not set: the built-in list of main lifts decides. */
  heavy?: boolean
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
  /** Week of the weights plan when the session was started, counting on past 12. */
  programWeek?: number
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

/** The plan's two weekly sessions: treadmill or StairMaster, and bike. */
export type CardioSlot = 'machine' | 'bike'

export interface CardioValues {
  type: string
  intensity: Intensity
  durationSec: number
  distanceKm?: number
  avgHr?: number
  effort?: number
  notes?: string
  /** Set when this was a session from the 12-week cardio plan. */
  plan?: { week: number; slot: CardioSlot }
}

export interface CardioEntry extends CardioValues {
  id: string
  sessionId: string
  completedAt: number
}

export type Action = 'start' | 'increase' | 'repeat' | 'reduce' | 'light'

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
  /** Finished sessions a week needs to count towards the streak. */
  weeklyGoal?: number
  /** Cardio plan week chosen by hand, and when. */
  cardioPlan?: { week: number; since: number }
}

export const measureOf = (kind: Kind): 'reps' | 'seconds' | 'metres' =>
  kind === 'carry' ? 'metres' : kind === 'hold' || kind === 'mobility' ? 'seconds' : 'reps'

export const unitOf = (kind: Kind) =>
  ({ reps: 'reps', seconds: 's', metres: 'm' })[measureOf(kind)]
