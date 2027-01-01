import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteSession, setFinished, setSessionExercises, setSessionNotes, type SessionRef } from '../db'
import { planPosition, slotFor } from '../cardioPlan'
import { longDate } from '../dates'
import type { Intensity, SetEntry } from '../model'
import { pastSessions, programWeek, targetFor } from '../progression'
import { save, setRest } from '../stores'
import { ConfirmButton, ExerciseOptions } from '../ui'
import { CardioCard } from './CardioCard'
import { ExerciseCard } from './ExerciseCard'

export function SessionScreen(p: { date: string; weekday: number; onChoose?: () => void; onBack?: () => void }) {
  const id = `${p.date}-${p.weekday}`
  const data = useLiveQuery(async () => {
    const [session, days, exercises, settings, sessions] = await Promise.all([
      db.sessions.get(id), db.plan.toArray(), db.exercises.toArray(), db.settings.get('settings'), db.sessions.toArray(),
    ])
    const day = days.find((d) => d.weekday === p.weekday)
    const snapshot = session?.planSnapshot ?? { title: day?.title ?? '', exerciseIds: day?.exerciseIds ?? [], cardio: day?.cardio }
    const [sets, cardio, decisions] = await Promise.all([
      db.sets.where('exerciseId').anyOf(snapshot.exerciseIds).toArray(),
      db.cardio.toArray(),
      db.decisions.where('sessionId').equals(id).toArray(),
    ])
    return { id, session, snapshot, isRest: !session && !!day?.isRest, days, exercises, settings, sessions, sets, cardio, decisions }
  }, [id, p.weekday])

  const [open, setOpen] = useState<string | null | undefined>(undefined)
  const [notes, setNotes] = useState<string | null>(null)
  useEffect(() => { setOpen(undefined); setNotes(null) }, [id])
  // A card you open moves to the top, so its controls are on screen.
  useEffect(() => { if (open) document.getElementById(`card-${open}`)?.scrollIntoView({ block: 'start' }) }, [open])

  if (!data || data.id !== id) return null
  const { session, snapshot, settings, sessions } = data
  const ref: SessionRef = { date: p.date, weekday: p.weekday, snapshot }
  const context = { date: p.date, programStart: settings?.programStart, bodyweightKg: settings?.bodyweightKg }
  const week = programWeek(settings?.programStart, p.date)
  const target = targetFor(week)
  const list = snapshot.exerciseIds.flatMap((x) => data.exercises.find((e) => e.id === x) ?? [])
  const mine = (exId: string) => data.sets.filter((s) => s.sessionId === id && s.exerciseId === exId).sort((a, b) => a.order - b.order)
  const isDone = (exId: string, kind: string) => mine(exId).filter((s: SetEntry) => !s.warmup).length >= (kind === 'mobility' ? 1 : target.sets.min)
  const myCardio = data.cardio.filter((c) => c.sessionId === id).sort((a, b) => a.completedAt - b.completedAt)
  const intensities = [...new Set([snapshot.cardio, ...myCardio.map((c) => c.intensity)].filter((x): x is Intensity => !!x))]
  const hasEntries = myCardio.length > 0 || list.some((e) => mine(e.id).length > 0)
  const firstOpen = list.find((e) => !isDone(e.id, e.kind))?.id ?? (intensities[0] && !myCardio.length ? intensities[0] : null)
  const current = open === undefined ? firstOpen : open
  const before = (sid: string) => {
    const s = sessions.find((x) => x.id === sid)
    return s && s.id !== id && (s.date < p.date || (s.date === p.date && s.startedAt < (session?.startedAt ?? Infinity))) ? s : undefined
  }
  const previousCardio = (i: Intensity) => data.cardio
    .flatMap((entry) => { const s = before(entry.sessionId); return s && entry.intensity === i ? [{ date: s.date, entry }] : [] })
    .sort((a, b) => (a.date === b.date ? a.entry.completedAt - b.entry.completedAt : a.date < b.date ? -1 : 1)).at(-1)
  const position = planPosition(data.cardio, settings?.cardioPlan)
  const canAdd = data.exercises.filter((e) => !e.archived && !snapshot.exerciseIds.includes(e.id))

  return (
    <>
      <header className="top">
        {p.onBack && <button type="button" className="link back" onClick={p.onBack}>‹ History</button>}
        <p className="eyebrow">{longDate(p.date)}</p>
        <div className="row between">
          <h1>{snapshot.title}</h1>
          {p.onChoose && <button type="button" className="pill" onClick={p.onChoose}>Change</button>}
        </div>
        {!data.isRest && list.length > 0 && (
          <p className="sub">Week {week}: {target.sets.min === target.sets.max ? target.sets.min : `${target.sets.min}–${target.sets.max}`} sets, {target.rirLabel} RIR</p>
        )}
      </header>

      {data.isRest && (
        <div className="empty">
          <p>Nothing planned today.</p>
          {p.onChoose && <button type="button" className="btn primary big" onClick={p.onChoose}>Train anyway</button>}
        </div>
      )}

      {list.map((ex, i) => (
        <ExerciseCard key={`${id}:${ex.id}`} ex={ex} sessionRef={ref} sets={mine(ex.id)} context={context}
          past={pastSessions(data.sets.filter((s) => s.exerciseId === ex.id), sessions, { id, date: p.date, startedAt: session?.startedAt })}
          decision={data.decisions.find((d) => d.exerciseId === ex.id)}
          open={current === ex.id} onToggle={() => setOpen(current === ex.id ? null : ex.id)}
          onNext={() => setOpen([...list.slice(i + 1), ...list.slice(0, i)].find((e) => !isDone(e.id, e.kind))?.id ?? intensities[0] ?? null)}
          onRemove={() => save(setSessionExercises(ref, snapshot.exerciseIds.filter((x) => x !== ex.id)))} />
      ))}
      {intensities.map((i) => (
        <CardioCard key={`${id}:${i}`} intensity={i} sessionRef={ref} entries={myCardio.filter((c) => c.intensity === i)}
          previous={previousCardio(i)}
          plan={i === 'intense' ? { week: position.week, slot: slotFor(p.weekday, data.days, position.done) } : undefined} open={current === i} onToggle={() => setOpen(current === i ? null : i)} />
      ))}

      {!data.isRest && (
        <div className="after">
          <select className="btn" aria-label="Add an exercise" value="" onChange={(e) => {
            const x = e.target.value
            void save(setSessionExercises(ref, [...snapshot.exerciseIds, x])).then((r) => { if (r.ok) setOpen(x) })
          }}>
            <option value="" disabled>Add an exercise</option>
            <ExerciseOptions exercises={canAdd} />
          </select>
          <textarea className="text" aria-label="Session notes" placeholder="Session notes" rows={2}
            value={notes ?? session?.notes ?? ''}
            onChange={(e) => { setNotes(e.target.value); void save(setSessionNotes(ref, e.target.value)) }} />
          {session?.finishedAt ? (
            <div className="finished">
              <strong>✓ Session complete</strong>
              <button type="button" className="pill" onClick={() => save(setFinished(id, false))}>Reopen</button>
            </div>
          ) : (
            <button type="button" className="btn big finish" disabled={!hasEntries} onClick={() => { setRest(null); void save(setFinished(id, true)) }}>
              {hasEntries ? 'Finish session' : 'Log something to finish'}
            </button>
          )}
          {session && <ConfirmButton className="quiet" label="Delete session" confirm="Tap again to delete everything in it"
            onConfirm={() => save(deleteSession(id)).then((r) => { if (r.ok) p.onBack?.() })} />}
        </div>
      )}
    </>
  )
}
