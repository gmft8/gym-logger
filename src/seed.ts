import type { Exercise, Group, Kind, PlanDay } from './model'

const ex = (
  id: string, group: Group, name: string, kind: Kind, min: number, max: number,
  increment: number, restSec: number, perSide = false,
): Exercise => ({ id, name, group, kind, range: { min, max }, increment, restSec, perSide, archived: false })

export const EXERCISES: Exercise[] = [
  ex('squat', 'lower', 'Squat', 'weighted', 5, 8, 2.5, 180),
  ex('romanian-deadlift', 'lower', 'Romanian deadlift', 'weighted', 5, 8, 2.5, 180),
  ex('split-squat', 'lower', 'Split squat', 'weighted', 8, 12, 2, 90, true),
  ex('calf-raise', 'lower', 'Calf raise', 'weighted', 10, 15, 2.5, 60),
  ex('plank', 'core', 'Plank', 'hold', 30, 60, 2.5, 60),
  ex('pull-up', 'pull', 'Pull-up', 'bodyweight', 5, 10, 2.5, 150),
  ex('barbell-row', 'pull', 'Barbell row', 'weighted', 5, 8, 2.5, 150),
  ex('single-arm-row', 'pull', 'Single-arm row', 'weighted', 8, 12, 2, 90, true),
  ex('face-pull', 'pull', 'Face pull', 'weighted', 10, 15, 2.5, 60),
  ex('dead-bug', 'core', 'Dead bug', 'bodyweight', 8, 15, 2.5, 60, true),
  ex('bench-press', 'push', 'Bench press', 'weighted', 5, 8, 2.5, 180),
  ex('overhead-press', 'push', 'Overhead press', 'weighted', 5, 8, 2.5, 150),
  ex('incline-dumbbell-press', 'push', 'Incline dumbbell press', 'weighted', 8, 12, 2, 120),
  ex('lateral-raise', 'push', 'Lateral raise', 'weighted', 10, 15, 1, 60),
  ex('pallof-press', 'core', 'Pallof press', 'weighted', 10, 15, 2.5, 60, true),
  ex('trap-bar-deadlift', 'lower', 'Trap bar deadlift', 'weighted', 5, 8, 2.5, 180),
  ex('kettlebell-swing', 'lower', 'Kettlebell swing', 'weighted', 10, 20, 4, 90),
  ex('push-up', 'push', 'Push-up', 'bodyweight', 8, 15, 2.5, 90),
  ex('farmers-carry', 'core', "Farmer's carry", 'carry', 20, 40, 2, 90),
  ex('suitcase-carry', 'core', 'Suitcase carry', 'carry', 20, 40, 2, 60, true),
  ex('mobility', 'mobility', 'Hip and thoracic mobility', 'mobility', 300, 600, 0, 0),
]

/** Version 1 had no groups: use the built-in one, or 'other' for exercises you added yourself. */
export const withGroup = <T extends { id?: unknown; group?: unknown; kind?: unknown }>(e: T): T & { group: Group } => ({
  ...e,
  group: (e.group as Group) ?? EXERCISES.find((x) => x.id === e.id)?.group ?? (e.kind === 'mobility' ? 'mobility' : e.kind === 'carry' ? 'core' : 'other'),
})

export const PLAN: PlanDay[] = [
  { weekday: 1, title: 'Intense cardio', isRest: false, exerciseIds: [], cardio: 'intense' },
  { weekday: 2, title: 'Lower body', isRest: false, cardio: 'zone2',
    exerciseIds: ['squat', 'romanian-deadlift', 'split-squat', 'calf-raise', 'plank'] },
  { weekday: 3, title: 'Intense cardio', isRest: false, exerciseIds: [], cardio: 'intense' },
  { weekday: 4, title: 'Upper pull', isRest: false, cardio: 'zone2',
    exerciseIds: ['pull-up', 'barbell-row', 'single-arm-row', 'face-pull', 'dead-bug'] },
  { weekday: 5, title: 'Rest', isRest: true, exerciseIds: [] },
  { weekday: 6, title: 'Upper push', isRest: false, cardio: 'zone2',
    exerciseIds: ['bench-press', 'overhead-press', 'incline-dumbbell-press', 'lateral-raise', 'pallof-press'] },
  { weekday: 7, title: 'Full-body functional', isRest: false, cardio: 'zone2',
    exerciseIds: ['trap-bar-deadlift', 'kettlebell-swing', 'push-up', 'farmers-carry', 'suitcase-carry', 'mobility'] },
]
