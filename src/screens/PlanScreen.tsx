import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { PLAN_WEEKS, planPosition, workoutFor } from '../cardioPlan'
import { db, updateSettings } from '../db'
import { DAY_NAMES, localDate, shortDate } from '../dates'
import { blockOf, BLOCKS, goesHeavy, LIFT_WEEKS, programWeek, roundOf, startForWeek, weekBegins, weekInRound } from '../liftPlan'
import type { CardioEntry, Exercise, Intensity, PlanDay } from '../model'
import { save } from '../stores'
import { Choices, ExerciseOptions } from '../ui'

function DayEditor({ day, exercises, onBack }: { day: PlanDay; exercises: Exercise[]; onBack: () => void }) {
  const [title, setTitle] = useState(day.title)
  const put = (patch: Partial<PlanDay>) => save(db.plan.put({ ...day, title: title.trim() || day.title, ...patch }))
  const ids = day.exerciseIds
  const move = (i: number, by: number) => {
    const next = [...ids]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    void put({ exerciseIds: next })
  }
  return (
    <>
      <header className="top"><button type="button" className="link back" onClick={onBack}>‹ Plan</button><h1>{DAY_NAMES[day.weekday]}</h1></header>
      <section className="panel">
        <label className="field"><span className="field-label">Name</span>
          <input className="text" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => put({})} /></label>
        <Choices label="Day type" value={day.isRest ? 'rest' : 'train'} onChange={(v) => v && put({ isRest: v === 'rest' })}
          options={[{ value: 'train', label: 'Training' }, { value: 'rest', label: 'Rest' }]} />
        {!day.isRest && (
          <>
            <Choices<string> label="Cardio" value={day.cardio ?? 'none'} onChange={(v) => put({ cardio: v === 'none' ? undefined : v as Intensity })}
              options={[{ value: 'none', label: 'None' }, { value: 'zone2', label: 'Zone 2' }, { value: 'intense', label: 'Intense' }]} />
            <h3>Exercises</h3>
            <ul className="list">
              {ids.map((id, i) => {
                const name = exercises.find((e) => e.id === id)?.name ?? id
                return (
                  <li key={id} className="order">
                    <span className="grow">{name}</span>
                    <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${name} up`}>↑</button>
                    <button type="button" disabled={i === ids.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${name} down`}>↓</button>
                    <button type="button" onClick={() => put({ exerciseIds: ids.filter((x) => x !== id) })} aria-label={`Remove ${name}`}>✕</button>
                  </li>
                )
              })}
            </ul>
            <select className="btn" aria-label="Add an exercise" value="" onChange={(e) => put({ exerciseIds: [...ids, e.target.value] })}>
              <option value="" disabled>Add an exercise</option>
              <ExerciseOptions exercises={exercises.filter((e) => !e.archived && !ids.includes(e.id))} />
            </select>
          </>
        )}
        <p className="sub">Changes save as you make them. Sessions already started keep their old plan.</p>
      </section>
    </>
  )
}

function LiftPlanPanel({ programStart, exercises }: { programStart?: string; exercises: Exercise[] }) {
  const today = localDate()
  const week = programWeek(programStart, today)
  const now = weekInRound(week)
  const block = blockOf(week)
  const heavy = exercises.filter((e) => !e.archived && goesHeavy(e)).map((e) => e.name)
  return (
    <section className="panel">
      <h2>Weights plan</h2>
      <p className="sub">Weeks follow the calendar. If you miss one, or need a light week early, choose it here. A session you have already started keeps its week.{roundOf(week) > 1 && ` This is round ${roundOf(week)}.`}</p>
      <label className="field"><span className="field-label">You are in</span>
        <select className="btn" value={now} onChange={(e) => save(updateSettings({ programStart: startForWeek(programStart, today, Number(e.target.value)) }))}>
          {Array.from({ length: LIFT_WEEKS }, (_, i) => <option key={i} value={i + 1}>Week {i + 1} of {LIFT_WEEKS}</option>)}
        </select></label>
      <ul className="list">
        {BLOCKS.map((b) => (
          <li key={b.from} className="cardio-weeks" aria-current={b === block ? 'step' : undefined}>
            <div className="row between"><b>{b.from === b.to ? `Week ${b.from}` : `Weeks ${b.from}–${b.to}`}: {b.name.toLowerCase()}</b>
              <span className={`count ${b === block ? 'done' : ''}`}>{b === block ? 'Now' : b.to < now ? 'Done' : programStart ? `from ${shortDate(weekBegins(programStart, today, b.from))}` : ''}</span></div>
            <span className="sub">{b.block === 'ease' && roundOf(week) > 1 ? '3 sets with 3–4 in reserve.' : b.about}</span>
            {b.block === 'heavy' && <span className="sub">{heavy.length ? `Main lifts: ${heavy.join(', ')}.` : 'No main lifts chosen.'} Change this per exercise in Exercises.</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function CardioPlanPanel({ entries, chosen }: { entries: CardioEntry[]; chosen?: { week: number; since: number } }) {
  const { week, done } = planPosition(entries, chosen)
  const rows = Array.from({ length: PLAN_WEEKS / 2 }, (_, i) => i * 2 + 1)
  return (
    <section className="panel">
      <h2>Cardio plan</h2>
      <p className="sub">For your intense cardio days. You move on once both sessions of a week are logged{done.length ? '; one is done this week' : ''}.</p>
      <label className="field"><span className="field-label">You are in</span>
        <select className="btn" value={week} onChange={(e) => save(updateSettings({ cardioPlan: { week: Number(e.target.value), since: Date.now() } }))}>
          {Array.from({ length: PLAN_WEEKS }, (_, i) => <option key={i} value={i + 1}>Week {i + 1} of {PLAN_WEEKS}</option>)}
        </select></label>
      <ul className="list">
        {rows.map((w) => {
          const [a, b] = [workoutFor(w, 'machine'), workoutFor(w, 'bike')]
          const now = week === w || week === w + 1
          return (
            <li key={w} className="cardio-weeks">
              <div className="row between"><b>Weeks {w}–{w + 1}</b><span className={`count ${now ? 'done' : ''}`}>{now ? 'Now, ' : ''}{a.minutes} min</span></div>
              <span className="sub">{a.machine}: {a.title}</span>
              <span className="sub">{b.machine}: {b.title}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function PlanScreen() {
  const data = useLiveQuery(async () => ({ plan: await db.plan.orderBy('weekday').toArray(), exercises: await db.exercises.toArray(),
    cardio: await db.cardio.toArray(), settings: await db.settings.get('settings') }))
  const [day, setDay] = useState<number | null>(null)
  if (!data) return null
  const back = () => { setDay(null); window.scrollTo(0, 0) }
  const chosen = data.plan.find((d) => d.weekday === day)
  if (chosen) return <DayEditor day={chosen} exercises={data.exercises} onBack={back} />
  const cardio = { intense: 'intense cardio', zone2: 'zone 2' }
  return (
    <>
      <header className="top"><h1>Weekly plan</h1></header>
      <section className="panel">
        <ul className="list">
          {data.plan.map((d) => (
            <li key={d.weekday}><button type="button" onClick={() => { setDay(d.weekday); window.scrollTo(0, 0) }}>
              <span className="dayname">{DAY_NAMES[d.weekday].slice(0, 3)}</span>
              <span className="grow"><b>{d.title}</b><span className="sub">{d.isRest ? 'Rest day' : [
                d.exerciseIds.length ? `${d.exerciseIds.length} exercises` : '', d.cardio ? cardio[d.cardio] : '',
              ].filter(Boolean).join(' + ') || 'Nothing planned'}</span></span>
              <span className="edit">Edit</span>
            </button></li>
          ))}
        </ul>
      </section>
      <LiftPlanPanel programStart={data.settings?.programStart} exercises={data.exercises} />
      {data.plan.some((d) => !d.isRest && d.cardio === 'intense') && <CardioPlanPanel entries={data.cardio} chosen={data.settings?.cardioPlan} />}
    </>
  )
}
