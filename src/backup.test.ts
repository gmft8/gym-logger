import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { cardioCsv, createBackup, parseBackup, restoreBackup, setsCsv } from './backup'
import { db, deleteSet, logCardio, logSet, setFinished, setSessionNotes, updateSettings } from './db'

const ref = { date: '2027-01-05', weekday: 2, snapshot: { title: 'Lower body', exerciseIds: ['squat'], cardio: 'zone2' as const } }

beforeEach(async () => { await db.delete(); await db.open() })

describe('saving', () => {
  it('creates the session with the first set and starts week 1', async () => {
    await Promise.all([logSet(ref, 'squat', { loadKg: 60, reps: 8 }), logSet(ref, 'squat', { loadKg: 60, reps: 7 })])
    expect(await db.sessions.count()).toBe(1)
    expect((await db.sets.toArray()).map((s) => s.order).sort()).toEqual([1, 2])
    expect((await db.settings.get('settings'))?.programStart).toBe('2027-01-05')
  })
  it('remembers the plan week a session was started in', async () => {
    await updateSettings({ programStart: '2026-11-10' })
    await logSet(ref, 'squat', { loadKg: 60, reps: 5 })
    await updateSettings({ programStart: '2027-01-05' })
    expect((await db.sessions.toArray())[0].programWeek).toBe(9)
    const b = await createBackup()
    expect(() => parseBackup(JSON.stringify(b))).not.toThrow()
    b.data.sessions[0].programWeek = 'x'
    expect(() => parseBackup(JSON.stringify(b))).toThrow('damaged')
  })
  it('can save notes before the first set', async () => {
    await setSessionNotes(ref, 'hello')
    expect((await db.sessions.toArray())[0]).toMatchObject({ notes: 'hello', programWeek: 1 })
  })
  it('records what was suggested and chosen, and forgets it with the set', async () => {
    await logSet(ref, 'squat', { loadKg: 20, reps: 8, warmup: true }, { action: 'increase', suggestedLoad: 62.5, reason: 'r' })
    expect(await db.decisions.count()).toBe(0)
    await logSet(ref, 'squat', { loadKg: 60, reps: 8 }, { action: 'increase', suggestedLoad: 62.5, reason: 'r' })
    expect(await db.decisions.toArray()).toMatchObject([{ suggestedLoad: 62.5, chosenLoad: 60 }])
    await deleteSet((await db.sets.toArray()).find((s) => !s.warmup)!)
    expect(await db.decisions.count()).toBe(0)
  })
})

describe('backup', () => {
  it('restores exactly what was exported', async () => {
    await logSet(ref, 'squat', { loadKg: 62.5, reps: 8, rir: 3, notes: 'été, "good"' })
    await logCardio(ref, { type: 'Bike', intensity: 'zone2', durationSec: 1800, avgHr: 128, plan: { week: 3, slot: 'bike' } })
    await updateSettings({ cardioPlan: { week: 3, since: 5 } })
    await setFinished('2027-01-05-2', true)
    const before = await createBackup(123)
    const text = JSON.stringify(before)
    await db.delete(); await db.open()
    expect(await db.sets.count()).toBe(0)
    await restoreBackup(parseBackup(text))
    const after = await createBackup(123)
    expect(after.data.settings[0].lastBackupAt).toBe(123)
    delete after.data.settings[0].lastBackupAt
    expect(JSON.parse(JSON.stringify(after))).toEqual(JSON.parse(text))
  })
  it('refuses damaged or foreign files', async () => {
    const good = await createBackup()
    expect(() => parseBackup('nope')).toThrow('JSON')
    expect(() => parseBackup('{}')).toThrow('not a Gym Logger')
    expect(() => parseBackup(JSON.stringify({ ...good, schemaVersion: 99 }))).toThrow('newer')
    expect(() => parseBackup(JSON.stringify({ ...good, data: { ...good.data, sets: undefined } }))).toThrow('missing')
    expect(() => parseBackup(JSON.stringify({ ...good, data: { ...good.data, sets: [{ id: 1 }] } }))).toThrow('damaged')
    const orphan = { id: 'a', sessionId: 'gone', exerciseId: 'squat', order: 1, completedAt: 1 }
    expect(() => parseBackup(JSON.stringify({ ...good, data: { ...good.data, sets: [orphan] } }))).toThrow('no session')
  })
  it('writes CSV with quoting', async () => {
    await logSet(ref, 'squat', { loadKg: 62.5, reps: 8, rir: 3, notes: 'felt "ok", fine' })
    await logCardio(ref, { type: 'Bike', intensity: 'zone2', durationSec: 1800 })
    const s = await db.sessions.toArray()
    expect(setsCsv(s, await db.exercises.toArray(), await db.sets.toArray()).split('\r\n')[1])
      .toBe('2027-01-05,Lower body,Squat,1,no,62.5,8,,,3,"felt ""ok"", fine",')
    expect(cardioCsv(s, await db.cardio.toArray()).split('\r\n')[1]).toBe('2027-01-05,Lower body,Bike,zone2,30,,,,,')
  })
})

describe('upgrading from version 1', () => {
  const old = (e: object) => { const { group: _, ...rest } = e as { group?: string }; return rest }
  const custom = { id: 'mine', name: 'Hip thrust', kind: 'weighted', perSide: false, range: { min: 8, max: 12 }, increment: 2.5, restSec: 90, archived: false }

  it('adds groups on the phone and keeps edits and logged sets', async () => {
    await logSet(ref, 'squat', { loadKg: 60, reps: 8, rir: 3 })
    const now = await createBackup()
    await db.delete()
    const v1 = new Dexie('gym-logger')
    v1.version(1).stores({
      exercises: 'id', plan: 'weekday', sessions: 'id, date', sets: 'id, sessionId, exerciseId',
      cardio: 'id, sessionId', decisions: 'id, sessionId', settings: 'id',
    })
    for (const [t, rows] of Object.entries(now.data))
      await v1.table(t).bulkAdd(t === 'exercises' ? [...rows.map((e) => ({ ...old(e), increment: 1.25 })), custom] : rows)
    v1.close()
    await db.open()
    expect(await db.exercises.get('bench-press')).toMatchObject({ group: 'push', increment: 1.25 })
    expect(await db.exercises.get('pull-up')).toMatchObject({ group: 'pull' })
    expect(await db.exercises.get('mine')).toEqual({ ...custom, group: 'other' })
    expect(await db.sets.toArray()).toEqual(now.data.sets)
    expect(await db.sessions.toArray()).toEqual(now.data.sessions)
  })

  it('restores a version 1 backup', async () => {
    const b = await createBackup()
    const v1 = { ...b, schemaVersion: 1, data: { ...b.data, exercises: [...b.data.exercises.map(old), custom] } }
    await restoreBackup(parseBackup(JSON.stringify(v1)))
    expect((await db.exercises.get('squat'))?.group).toBe('lower')
    expect((await db.exercises.get('mine'))?.group).toBe('other')
  })
})
