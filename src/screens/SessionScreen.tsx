import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteSession, setFinished, setSessionExercises, setSessionNotes, type SessionRef } from '../db'
import { planPosition, slotFor } from '../cardioPlan'
import { localDate, longDate } from '../dates'
import type { Intensity, SetEntry } from '../model'
import { blockOf, programWeek, targetFor, weekInRound, weekOfPast } from '../liftPlan'
import { pastSessions } from '../progression'
import { save, setRest } from '../stores'
import { ConfirmButton, ExerciseOptions } from '../ui'
import { nextOpen, nextPlanned, notDone, weekDays } from '../week'
import { CardioCard, INTENSITY } from './CardioCard'
import { ExerciseCard } from './ExerciseCard'
import { FinishedPanel } from './FinishedPanel'
import type { Next } from './NextButton'
import { WeekStrip } from './WeekStrip'

/** `onChoose` and `onPick` are given on Today only: the first opens the list of sessions, the second goes straight to one. */
export function SessionScreen(p: {
  date: string; weekday: number; onChoose?: () => void; onPick?: (weekday: number) => void; onBack?: () => void
}) {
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
  // A session keeps the week it was started in, even if you change the plan afterwards.
  const week = session ? weekOfPast(session.programWeek, settings?.programStart, p.date) : programWeek(settings?.programStart, p.date)
  const context = { date: p.date, week, programStart: settings?.programStart, bodyweightKg: settings?.bodyweightKg }
  const block = blockOf(week).block
  const target = targetFor(week)
  const list = snapshot.exerciseIds.flatMap((x) => data.exercises.find((e) => e.id === x) ?? [])
  const mine = (exId: string) => data.sets.filter((s) => s.sessionId === id && s.exerciseId === exId).sort((a, b) => a.order - b.order)
  const isDone = (exId: string, kind: string) => mine(exId).filter((s: SetEntry) => !s.warmup).length >= (kind === 'mobility' ? 1 : target.sets.min)
  const myCardio = data.cardio.filter((c) => c.sessionId === id).sort((a, b) => a.completedAt - b.completedAt)
  const intensities = [...new Set([snapshot.cardio, ...myCardio.map((c) => c.intensity)].filter((x): x is Intensity => !!x))]
  const hasEntries = myCardio.length > 0 || list.some((e) => mine(e.id).length > 0)
  const firstOpen = session?.finishedAt ? null : list.find((e) => !isDone(e.id, e.kind))?.id ?? (intensities[0] && !myCardio.length ? intensities[0] : null)
  const current = open === undefined ? firstOpen : open
  const before = (sid: string) => {
    const s = sessions.find((x) => x.id === sid)
    return s && s.id !== id && (s.date < p.date || (s.date === p.date && s.startedAt < (session?.startedAt ?? Infinity))) ? s : undefined
  }
  const previousCardio = (i: Intensity) => data.cardio
    .flatMap((entry) => { const s = before(entry.sessionId); return s && entry.intensity === i ? [{ date: s.date, entry }] : [] })
    .sort((a, b) => (a.date === b.date ? a.entry.completedAt - b.entry.completedAt : a.date < b.date ? -1 : 1)).at(-1)
  const position = planPosition(data.cardio, settings?.cardioPlan)
  const parts = [
    ...list.map((e) => ({ id: e.id, name: e.name, done: isDone(e.id, e.kind) })),
    ...intensities.map((i) => ({ id: i as string, name: INTENSITY[i], done: myCardio.some((c) => c.intensity === i) })),
  ]
  const nextAfter = (index: number): Next | undefined => {
    const n = nextOpen(parts, index)
    if (n) return { label: `Next: ${n.name}`, go: () => setOpen(n.id) }
    if (!session?.finishedAt) return { label: 'Go to finish', go: () => document.getElementById('finish')?.scrollIntoView({ block: 'center' }) }
  }
  const today = localDate()
  const week7 = p.onChoose ? weekDays(data.days, sessions, today) : undefined
  const upNext = data.isRest ? nextPlanned(data.days, sessions, today) : undefined
  const canAdd = data.exercises.filter((e) => !e.archived && !snapshot.exerciseIds.includes(e.id))

  return (
    <>
      <header className="top">
        {p.onBack && <button type="button" className="link back" onClick={p.onBack}>‹ History</button>}
        <p className="eyebrow">{longDate(p.date)}{!data.isRest && list.length > 0 && `, week ${weekInRound(week)}${block === 'light' ? ', light' : block === 'heavy' ? ', heavier' : ''}`}</p>
        <div className="row between">
          <h1>{snapshot.title}</h1>
          {p.onChoose && <button type="button" className="pill" onClick={p.onChoose}>Change</button>}
        </div>
      </header>
      {week7 && <WeekStrip days={week7} onOpen={p.onChoose!} />}
      {session?.finishedAt && <FinishedPanel session={session} onToday={!!p.onChoose}
        onReopen={() => { setOpen(undefined); void save(setFinished(id, false)) }} />}

      {data.isRest && (
        <div className="empty">
          <p>Rest day.{upNext && <> Next: <b>{upNext.title}</b>, {upNext.when}.</>}</p>
          {week7 && notDone(week7, today).length > 0 && (
            <section className="panel">
              <h2>Not done this week</h2>
              <ul className="list">
                {notDone(week7, today).map((d) => (
                  <li key={d.weekday}><button type="button" onClick={() => p.onPick?.(d.weekday)}>
                    <b className="grow">{d.title}</b><span className="edit">Open</span>
                  </button></li>
                ))}
              </ul>
            </section>
          )}
          {p.onChoose && <button type="button" className="btn" onClick={p.onChoose}>Choose a session</button>}
        </div>
      )}

      {list.map((ex, i) => (
        <ExerciseCard key={`${id}:${ex.id}`} ex={ex} sessionRef={ref} sets={mine(ex.id)} context={context}
          past={pastSessions(data.sets.filter((s) => s.exerciseId === ex.id), sessions, { id, date: p.date, startedAt: session?.startedAt })}
          decision={data.decisions.find((d) => d.exerciseId === ex.id)}
          open={current === ex.id} onToggle={() => setOpen(current === ex.id ? null : ex.id)}
          onLog={() => setOpen(ex.id)} next={nextAfter(i)}
          onRemove={() => save(setSessionExercises(ref, snapshot.exerciseIds.filter((x) => x !== ex.id)))} />
      ))}
      {intensities.map((i, n) => (
        <CardioCard key={`${id}:${i}`} intensity={i} sessionRef={ref} entries={myCardio.filter((c) => c.intensity === i)}
          previous={previousCardio(i)} onLog={() => setOpen(i)} next={nextAfter(list.length + n)}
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
          {!session?.finishedAt && (
            <button id="finish" type="button" className="btn big finish" disabled={!hasEntries} onClick={() => {
              setRest(null)
              void save(setFinished(id, true)).then((r) => { if (r.ok) { setOpen(undefined); window.scrollTo(0, 0) } })
            }}>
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
