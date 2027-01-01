import { db, SCHEMA_VERSION } from './db'
import { PLAN_WEEKS } from './cardioPlan'
import { withGroup } from './seed'
import { GROUPS, type CardioEntry, type Exercise, type Session, type SetEntry } from './model'

const TABLES = ['exercises', 'plan', 'sessions', 'sets', 'cardio', 'decisions', 'settings'] as const
type TableName = (typeof TABLES)[number]
type Row = Record<string, unknown>

export interface Backup {
  app: 'gym-logger'
  schemaVersion: number
  exportedAt: number
  data: Record<TableName, Row[]>
}

export const createBackup = (now = Date.now()): Promise<Backup> =>
  db.transaction('r', TABLES.map((t) => db.table(t)), async () => {
    const data = {} as Backup['data']
    for (const t of TABLES) data[t] = await db.table(t).toArray()
    return { app: 'gym-logger', schemaVersion: SCHEMA_VERSION, exportedAt: now, data }
  })

const isObj = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => typeof v === 'string'
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const optNum = (v: unknown) => v === undefined || num(v)
const strs = (v: unknown) => Array.isArray(v) && v.every(str)
const isWeek = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= PLAN_WEEKS
const isDate = (v: unknown) => str(v) && /^\d{4}-\d{2}-\d{2}$/.test(v as string)

const CHECKS: Record<TableName, (r: Row) => boolean> = {
  exercises: (r) =>
    str(r.id) && str(r.name) && isObj(r.range) && num(r.range.min) && num(r.range.max) &&
    ['weighted', 'bodyweight', 'hold', 'carry', 'mobility'].includes(r.kind as string) && num(r.increment) && num(r.restSec) &&
    (r.heavy === undefined || typeof r.heavy === 'boolean') &&
    (r.group === undefined || GROUPS.some((g) => g.value === r.group)),
  plan: (r) => num(r.weekday) && str(r.title) && strs(r.exerciseIds),
  sessions: (r) =>
    str(r.id) && isDate(r.date) && num(r.weekday) && num(r.startedAt) && isObj(r.planSnapshot) && strs(r.planSnapshot.exerciseIds) &&
    (r.programWeek === undefined || (Number.isInteger(r.programWeek) && (r.programWeek as number) >= 1)),
  sets: (r) =>
    str(r.id) && str(r.sessionId) && str(r.exerciseId) && num(r.order) &&
    [r.loadKg, r.reps, r.seconds, r.metres, r.rir].every(optNum),
  cardio: (r) =>
    str(r.id) && str(r.sessionId) && str(r.type) && num(r.durationSec) &&
    (r.plan === undefined || (isObj(r.plan) && isWeek(r.plan.week) && ['machine', 'bike'].includes(r.plan.slot as string))),
  decisions: (r) => str(r.id) && str(r.sessionId) && str(r.exerciseId) && str(r.reason),
  settings: (r) => r.id === 'settings' && (r.programStart === undefined || isDate(r.programStart)) &&
    (r.weeklyGoal === undefined || (Number.isInteger(r.weeklyGoal) && (r.weeklyGoal as number) >= 1 && (r.weeklyGoal as number) <= 7)) &&
    (r.cardioPlan === undefined || (isObj(r.cardioPlan) && isWeek(r.cardioPlan.week) && num(r.cardioPlan.since))),
}

/** Throws a readable error unless the text is a complete, usable backup. */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON.')
  }
  if (!isObj(raw) || raw.app !== 'gym-logger' || !isObj(raw.data)) throw new Error('This is not a Gym Logger backup.')
  if (!num(raw.schemaVersion) || (raw.schemaVersion as number) > SCHEMA_VERSION)
    throw new Error('This backup was made by a newer version of the app. Update the app first.')
  for (const t of TABLES) {
    const rows = raw.data[t]
    if (!Array.isArray(rows)) throw new Error(`The backup is missing its ${t}.`)
    const bad = rows.findIndex((r) => !isObj(r) || !CHECKS[t](r))
    if (bad >= 0) throw new Error(`The backup is damaged (${t}, row ${bad + 1}). Nothing was changed.`)
  }
  const data = raw.data as Backup['data']
  if (data.plan.length !== 7) throw new Error('The backup has an incomplete weekly plan.')
  const sessions = new Set(data.sessions.map((s) => s.id))
  const exercises = new Set(data.exercises.map((e) => e.id))
  if (
    data.sets.some((s) => !sessions.has(s.sessionId) || !exercises.has(s.exerciseId)) ||
    data.cardio.some((c) => !sessions.has(c.sessionId))
  ) throw new Error('The backup is damaged: some entries have no session or exercise.')
  // Older backups are brought up to the current version.
  data.exercises = data.exercises.map(withGroup)
  return raw as unknown as Backup
}

/** Replaces everything. One transaction, so a failure leaves the current data untouched. */
export const restoreBackup = (b: Backup) =>
  db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(b.data[t])
    }
    const s = await db.settings.get('settings')
    await db.settings.put({ ...s, id: 'settings', lastBackupAt: num(b.exportedAt) ? b.exportedAt : undefined })
  })

const cell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
// The byte-order mark makes Excel read accents correctly.
const csv = (rows: unknown[][]) => '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'

const byDate = (sessions: Session[]) => {
  const map = new Map(sessions.map((s) => [s.id, s]))
  const key = (id: string) => `${map.get(id)?.date}|${map.get(id)?.startedAt}`
  return { map, compare: (a: string, b: string) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) }
}

export function setsCsv(sessions: Session[], exercises: Exercise[], sets: SetEntry[]) {
  const { map, compare } = byDate(sessions)
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  const rows = [...sets]
    .sort((a, b) => compare(a.sessionId, b.sessionId) || a.exerciseId.localeCompare(b.exerciseId) || a.order - b.order)
    .map((s) => {
      const session = map.get(s.sessionId)
      return [
        session?.date, session?.planSnapshot.title, names.get(s.exerciseId), s.order, s.warmup ? 'yes' : 'no',
        s.loadKg, s.reps, s.seconds, s.metres, s.rir, s.notes, session?.notes,
      ]
    })
  return csv([
    ['date', 'session', 'exercise', 'set', 'warmup', 'load_kg', 'reps', 'seconds', 'metres', 'rir', 'notes', 'session_notes'],
    ...rows,
  ])
}

export function cardioCsv(sessions: Session[], cardio: CardioEntry[]) {
  const { map, compare } = byDate(sessions)
  const rows = [...cardio]
    .sort((a, b) => compare(a.sessionId, b.sessionId) || a.completedAt - b.completedAt)
    .map((c) => [
      map.get(c.sessionId)?.date, map.get(c.sessionId)?.planSnapshot.title, c.type, c.intensity,
      Math.round(c.durationSec / 6) / 10, c.distanceKm, c.avgHr, c.effort, c.notes, map.get(c.sessionId)?.notes,
    ])
  return csv([
    ['date', 'session', 'type', 'intensity', 'duration_min', 'distance_km', 'avg_hr', 'effort_1_10', 'notes', 'session_notes'],
    ...rows,
  ])
}

/**
 * Opens the iPhone share sheet (Save to Files, AirDrop…), or downloads where sharing isn't available.
 * Returns false if you cancelled, so a cancelled backup never counts as a backup.
 */
export async function shareFile(name: string, text: string, type: string): Promise<boolean> {
  const file = new File([text], name, { type })
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
      // Anything else: fall through to a normal download.
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
