import type { Exercise, Kind, PlanDay } from './model'

const ex = (
  id: string, name: string, kind: Kind, min: number, max: number,
  increment: number, restSec: number, perSide = false,
): Exercise => ({ id, name, kind, range: { min, max }, increment, restSec, perSide, archived: false })

export const EXERCISES: Exercise[] = [
  ex('squat', 'Squat', 'weighted', 5, 8, 2.5, 180),
  ex('romanian-deadlift', 'Romanian deadlift', 'weighted', 5, 8, 2.5, 180),
  ex('split-squat', 'Split squat', 'weighted', 8, 12, 2, 90, true),
  ex('calf-raise', 'Calf raise', 'weighted', 10, 15, 2.5, 60),
  ex('plank', 'Plank', 'hold', 30, 60, 2.5, 60),
  ex('pull-up', 'Pull-up', 'bodyweight', 5, 10, 2.5, 150),
  ex('barbell-row', 'Barbell row', 'weighted', 5, 8, 2.5, 150),
  ex('single-arm-row', 'Single-arm row', 'weighted', 8, 12, 2, 90, true),
  ex('face-pull', 'Face pull', 'weighted', 10, 15, 2.5, 60),
  ex('dead-bug', 'Dead bug', 'bodyweight', 8, 15, 2.5, 60, true),
  ex('bench-press', 'Bench press', 'weighted', 5, 8, 2.5, 180),
  ex('overhead-press', 'Overhead press', 'weighted', 5, 8, 2.5, 150),
  ex('incline-dumbbell-press', 'Incline dumbbell press', 'weighted', 8, 12, 2, 120),
  ex('lateral-raise', 'Lateral raise', 'weighted', 10, 15, 1, 60),
  ex('pallof-press', 'Pallof press', 'weighted', 10, 15, 2.5, 60, true),
  ex('trap-bar-deadlift', 'Trap bar deadlift', 'weighted', 5, 8, 2.5, 180),
  ex('kettlebell-swing', 'Kettlebell swing', 'weighted', 10, 20, 4, 90),
  ex('push-up', 'Push-up', 'bodyweight', 8, 15, 2.5, 90),
  ex('farmers-carry', "Farmer's carry", 'carry', 20, 40, 2, 90),
  ex('suitcase-carry', 'Suitcase carry', 'carry', 20, 40, 2, 60, true),
  ex('mobility', 'Hip and thoracic mobility', 'mobility', 300, 600, 0, 0),
]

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
