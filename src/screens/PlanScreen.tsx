import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { DAY_NAMES } from '../dates'
import type { Exercise, Intensity, PlanDay } from '../model'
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

export function PlanScreen() {
  const data = useLiveQuery(async () => ({ plan: await db.plan.orderBy('weekday').toArray(), exercises: await db.exercises.toArray() }))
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
    </>
  )
}
