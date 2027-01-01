import Dexie, { type EntityTable } from 'dexie'
import type {
  CardioEntry, CardioValues, Decision, Exercise, PlanDay, PlanSnapshot, Session, SetEntry, SetValues, Settings,
} from './model'
import { programWeek } from './liftPlan'
import { EXERCISES, PLAN, withGroup } from './seed'

export const SCHEMA_VERSION = 2

class GymDb extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  plan!: EntityTable<PlanDay, 'weekday'>
  sessions!: EntityTable<Session, 'id'>
  sets!: EntityTable<SetEntry, 'id'>
  cardio!: EntityTable<CardioEntry, 'id'>
  decisions!: EntityTable<Decision, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor() {
    // 'strict' waits for the data to reach disk before a set counts as saved.
    super('gym-logger', { chromeTransactionDurability: 'strict' })
    this.version(1).stores({
      exercises: 'id',
      plan: 'weekday',
      sessions: 'id, date',
      sets: 'id, sessionId, exerciseId',
      cardio: 'id, sessionId',
      decisions: 'id, sessionId',
      settings: 'id',
    })
    // Version 2: exercises have a group.
    this.version(2).stores({}).upgrade((tx) =>
      tx.table('exercises').toCollection().modify((e, ref) => { ref.value = withGroup(e) }))
    this.on('populate', (tx) => {
      tx.table('exercises').bulkAdd(EXERCISES)
      tx.table('plan').bulkAdd(PLAN)
      tx.table('settings').add({ id: 'settings' })
    })
  }
}

export const db = new GymDb()

/** What is needed to create the session if this is its first entry. */
export interface SessionRef {
  date: string
  weekday: number
  snapshot: PlanSnapshot
}

export const sessionIdOf = (r: { date: string; weekday: number }) => `${r.date}-${r.weekday}`
// randomUUID needs HTTPS or localhost; getRandomValues does not.
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')

/** Call inside a transaction that includes sessions and settings. */
async function ensureSession(ref: SessionRef): Promise<string> {
  const id = sessionIdOf(ref)
  if (!(await db.sessions.get(id))) {
    const start = (await db.settings.get('settings'))?.programStart
    await db.sessions.add({
      id, date: ref.date, weekday: ref.weekday, startedAt: Date.now(), notes: '', planSnapshot: ref.snapshot,
      programWeek: programWeek(start, ref.date),
    })
  }
  return id
}

/** The first logged entry starts week 1. */
async function ensureProgramStart(date: string) {
  const s = await db.settings.get('settings')
  if (!s?.programStart) await db.settings.put({ ...s, id: 'settings', programStart: date })
}

export type Suggested = Pick<Decision, 'action' | 'suggestedLoad' | 'reason'>

export const logSet = (ref: SessionRef, exerciseId: string, values: SetValues, suggested?: Suggested) =>
  db.transaction('rw', db.sessions, db.sets, db.settings, db.decisions, async () => {
    const sessionId = await ensureSession(ref)
    await ensureProgramStart(ref.date)
    const existing = await db.sets.where({ sessionId, exerciseId }).toArray()
    const order = Math.max(0, ...existing.map((s) => s.order)) + 1
    const id = newId()
    await db.sets.add({ ...values, id, sessionId, exerciseId, order, completedAt: Date.now() })
    const decisionId = `${sessionId}:${exerciseId}`
    if (suggested && !values.warmup && !(await db.decisions.get(decisionId))) {
      await db.decisions.add({ ...suggested, id: decisionId, sessionId, exerciseId, chosenLoad: values.loadKg })
    }
    return id
  })

/** Keep the recorded choice in step with the first working set after an edit or delete. */
async function syncDecision(sessionId: string, exerciseId: string) {
  const id = `${sessionId}:${exerciseId}`
  const sets = await db.sets.where({ sessionId, exerciseId }).sortBy('order')
  const first = sets.find((s) => !s.warmup)
  if (!first) await db.decisions.delete(id)
  else await db.decisions.update(id, { chosenLoad: first.loadKg })
}

export const updateSet = (entry: SetEntry) =>
  db.transaction('rw', db.sets, db.decisions, async () => {
    await db.sets.put(entry)
    await syncDecision(entry.sessionId, entry.exerciseId)
  })

export const deleteSet = (entry: SetEntry) =>
  db.transaction('rw', db.sets, db.decisions, async () => {
    await db.sets.delete(entry.id)
    await syncDecision(entry.sessionId, entry.exerciseId)
  })

export const logCardio = (ref: SessionRef, values: CardioValues) =>
  db.transaction('rw', db.sessions, db.cardio, db.settings, async () => {
    const sessionId = await ensureSession(ref)
    await ensureProgramStart(ref.date)
    await db.cardio.add({ ...values, id: newId(), sessionId, completedAt: Date.now() })
  })

export const setSessionExercises = (ref: SessionRef, exerciseIds: string[]) =>
  db.transaction('rw', db.sessions, db.settings, async () => {
    const id = await ensureSession(ref)
    const s = (await db.sessions.get(id))!
    await db.sessions.put({ ...s, planSnapshot: { ...s.planSnapshot, exerciseIds } })
  })

export const setSessionNotes = (ref: SessionRef, notes: string) =>
  db.transaction('rw', db.sessions, db.settings, async () => {
    const id = await ensureSession(ref)
    await db.sessions.update(id, { notes })
  })

export const setFinished = (sessionId: string, finished: boolean) =>
  db.sessions.update(sessionId, { finishedAt: finished ? Date.now() : undefined })

export const deleteSession = (sessionId: string) =>
  db.transaction('rw', db.sessions, db.sets, db.cardio, db.decisions, async () => {
    await db.sets.where({ sessionId }).delete()
    await db.cardio.where({ sessionId }).delete()
    await db.decisions.where({ sessionId }).delete()
    await db.sessions.delete(sessionId)
  })

export const updateSettings = (patch: Partial<Settings>) =>
  db.transaction('rw', db.settings, async () => {
    const s = await db.settings.get('settings')
    await db.settings.put({ ...s, ...patch, id: 'settings' })
  })
