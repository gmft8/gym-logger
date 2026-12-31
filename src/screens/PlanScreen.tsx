import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId } from '../db'
import { DAY_NAMES } from '../dates'
import { unitOf, type Exercise, type Intensity, type Kind, type PlanDay } from '../model'
import { save } from '../stores'
import { Choices, NumberField } from '../ui'

const KINDS: { value: Kind; label: string }[] = [
  { value: 'weighted', label: 'Weight × reps' }, { value: 'bodyweight', label: 'Bodyweight ± load' },
  { value: 'hold', label: 'Timed hold' }, { value: 'carry', label: 'Carry' }, { value: 'mobility', label: 'Mobility' },
]
const DEFAULT_RANGE: Record<Kind, Exercise['range']> = {
  weighted: { min: 8, max: 12 }, bodyweight: { min: 8, max: 12 }, hold: { min: 30, max: 60 }, carry: { min: 20, max: 40 }, mobility: { min: 300, max: 600 },
}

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
              {exercises.filter((e) => !e.archived && !ids.includes(e.id)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </>
        )}
        <p className="sub">Changes save as you make them. Sessions already started keep their old plan.</p>
      </section>
    </>
  )
}

function ExerciseEditor({ initial, isNew, onBack }: { initial: Exercise; isNew: boolean; onBack: () => void }) {
  const [ex, setEx] = useState(initial)
  const used = useLiveQuery(() => db.sets.where('exerciseId').equals(initial.id).count(), [initial.id]) ?? 1
  const set = (patch: Partial<Exercise>) => setEx({ ...ex, ...patch })
  const unit = unitOf(ex.kind)
  const problem = !ex.name.trim() ? 'Enter a name' : !(ex.range.min > 0 && ex.range.max >= ex.range.min) ? 'Check the range' : ''
  const step = ex.kind === 'mobility' ? 30 : unit === 'reps' ? 1 : 5
  const loaded = ex.kind !== 'mobility'
  return (
    <>
      <header className="top"><button type="button" className="link back" onClick={onBack}>‹ Plan</button><h1>{isNew ? 'New exercise' : 'Edit exercise'}</h1></header>
      <section className="panel">
        <label className="field"><span className="field-label">Name</span>
          <input className="text" value={ex.name} onChange={(e) => set({ name: e.target.value })} /></label>
        {isNew || used === 0
          ? <Choices label="Logged as" options={KINDS} value={ex.kind} onChange={(kind) => kind && set({ kind, range: DEFAULT_RANGE[kind] })} />
          : <p className="sub">Logged as {KINDS.find((k) => k.value === ex.kind)?.label.toLowerCase()}. This is fixed once sets exist.</p>}
        <NumberField label="Range from" unit={unit} integer step={step} value={ex.range.min || undefined} onChange={(v) => set({ range: { ...ex.range, min: v ?? 0 } })} />
        <NumberField label="Range to" unit={unit} integer step={step} value={ex.range.max || undefined} onChange={(v) => set({ range: { ...ex.range, max: v ?? 0 } })} />
        {loaded && <NumberField label="Smallest load step" unit="kg" step={0.5} value={ex.increment} onChange={(v) => set({ increment: v ?? 0 })} />}
        <NumberField label="Rest" unit="s, 0 = no timer" integer step={15} value={ex.restSec} onChange={(v) => set({ restSec: v ?? 0 })} />
        <Choices label="Sides" value={ex.perSide ? 'each' : 'both'} onChange={(v) => v && set({ perSide: v === 'each' })}
          options={[{ value: 'both', label: 'Both together' }, { value: 'each', label: 'One at a time' }]} />
        <button type="button" className="btn primary big" disabled={!!problem} onClick={async () => {
          if ((await save(db.exercises.put({ ...ex, name: ex.name.trim() }))).ok) onBack()
        }}>{problem || 'Save exercise'}</button>
        {!isNew && <button type="button" className="btn" onClick={async () => {
          if ((await save(db.exercises.put({ ...initial, archived: !initial.archived }))).ok) onBack()
        }}>{initial.archived ? 'Bring back' : 'Hide from the add lists'}</button>}
      </section>
    </>
  )
}

export function PlanScreen() {
  const data = useLiveQuery(async () => ({ plan: await db.plan.orderBy('weekday').toArray(), exercises: await db.exercises.toArray() }))
  const [day, setDay] = useState<number | null>(null)
  const [editing, setEditing] = useState<{ ex: Exercise; isNew: boolean } | null>(null)
  if (!data) return null
  const exercises = [...data.exercises].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name))
  const back = () => { setDay(null); setEditing(null); window.scrollTo(0, 0) }
  const chosen = data.plan.find((d) => d.weekday === day)
  if (chosen) return <DayEditor day={chosen} exercises={exercises} onBack={back} />
  if (editing) return <ExerciseEditor initial={editing.ex} isNew={editing.isNew} onBack={back} />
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
      <section className="panel">
        <h2>Exercises</h2>
        <button type="button" className="btn" onClick={() => {
          setEditing({ isNew: true, ex: { id: newId(), name: '', kind: 'weighted', perSide: false, range: DEFAULT_RANGE.weighted, increment: 2.5, restSec: 90, archived: false } })
          window.scrollTo(0, 0)
        }}>New exercise</button>
        <ul className="list">
          {exercises.map((e) => (
            <li key={e.id}><button type="button" onClick={() => { setEditing({ ex: e, isNew: false }); window.scrollTo(0, 0) }}>
              <span className="grow"><b>{e.name}</b><span className="sub">{e.archived ? 'Hidden · ' : ''}{e.range.min}–{e.range.max} {unitOf(e.kind)}
                {e.kind !== 'mobility' && ` · ${e.increment} kg steps`}{e.restSec > 0 && ` · ${e.restSec} s rest`}</span></span>
              <span className="edit">Edit</span>
            </button></li>
          ))}
        </ul>
      </section>
    </>
  )
}
