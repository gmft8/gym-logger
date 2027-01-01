import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId } from '../db'
import { GROUPS, unitOf, type Exercise, type Kind } from '../model'
import { goesHeavy, HEAVY_RANGE } from '../liftPlan'
import { save } from '../stores'
import { byGroup, Choices, NumberField } from '../ui'

const KINDS: { value: Kind; label: string }[] = [
  { value: 'weighted', label: 'Weight × reps' }, { value: 'bodyweight', label: 'Bodyweight ± load' },
  { value: 'hold', label: 'Timed hold' }, { value: 'carry', label: 'Carry' }, { value: 'mobility', label: 'Mobility' },
]
const DEFAULT_RANGE: Record<Kind, Exercise['range']> = {
  weighted: { min: 8, max: 12 }, bodyweight: { min: 8, max: 12 }, hold: { min: 30, max: 60 }, carry: { min: 20, max: 40 }, mobility: { min: 300, max: 600 },
}

function ExerciseEditor({ initial, isNew, onBack }: { initial: Exercise; isNew: boolean; onBack: () => void }) {
  const [ex, setEx] = useState(initial)
  const used = useLiveQuery(() => db.sets.where('exerciseId').equals(initial.id).count(), [initial.id]) ?? 1
  const set = (patch: Partial<Exercise>) => setEx({ ...ex, ...patch })
  const unit = unitOf(ex.kind)
  const problem = !ex.name.trim() ? 'Enter a name' : ex.group === 'other' ? 'Choose a group' : !(ex.range.min > 0 && ex.range.max >= ex.range.min) ? 'Check the range' : ''
  const step = ex.kind === 'mobility' ? 30 : unit === 'reps' ? 1 : 5
  const loaded = ex.kind !== 'mobility'
  return (
    <>
      <header className="top"><button type="button" className="link back" onClick={onBack}>‹ Exercises</button><h1>{isNew ? 'New exercise' : 'Edit exercise'}</h1></header>
      <section className="panel">
        <label className="field"><span className="field-label">Name</span>
          <input className="text" value={ex.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <Choices label="Group" options={GROUPS.filter((g) => g.value !== 'other')} value={ex.group} onChange={(group) => group && set({ group })} />
        {isNew || used === 0
          ? <Choices label="Logged as" options={KINDS} value={ex.kind} onChange={(kind) => kind && set({ kind, range: DEFAULT_RANGE[kind] })} />
          : <p className="sub">Logged as {KINDS.find((k) => k.value === ex.kind)?.label.toLowerCase()}. This is fixed once sets exist.</p>}
        <NumberField label="Range from" unit={unit} integer step={step} value={ex.range.min || undefined} onChange={(v) => set({ range: { ...ex.range, min: v ?? 0 } })} />
        <NumberField label="Range to" unit={unit} integer step={step} value={ex.range.max || undefined} onChange={(v) => set({ range: { ...ex.range, max: v ?? 0 } })} />
        {loaded && <NumberField label="Smallest load step" unit="kg" step={0.5} value={ex.increment} onChange={(v) => set({ increment: v ?? 0 })} />}
        <NumberField label="Rest" unit="s, 0 = no timer" integer step={15} value={ex.restSec} onChange={(v) => set({ restSec: v ?? 0 })} />
        <Choices label="Sides" value={ex.perSide ? 'each' : 'both'} onChange={(v) => v && set({ perSide: v === 'each' })}
          options={[{ value: 'both', label: 'Both together' }, { value: 'each', label: 'One at a time' }]} />
        {ex.kind === 'weighted' && <Choices label="Weeks 9–11 of the weights plan" value={goesHeavy(ex) ? 'heavy' : 'usual'} onChange={(v) => v && set({ heavy: v === 'heavy' })}
          options={[{ value: 'usual', label: 'Usual reps' }, { value: 'heavy', label: `Heavier, ${HEAVY_RANGE.min}–${HEAVY_RANGE.max} reps` }]} />}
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

export function ExercisesScreen() {
  const exercises = useLiveQuery(() => db.exercises.toArray())
  const [editing, setEditing] = useState<{ ex: Exercise; isNew: boolean } | null>(null)
  const [returnTo, setReturnTo] = useState(0)
  if (!exercises) return null
  const edit = (ex: Exercise, isNew: boolean) => { setReturnTo(window.scrollY); setEditing({ ex, isNew }); window.scrollTo(0, 0) }
  // Come back to the same place in the list.
  const back = () => { setEditing(null); requestAnimationFrame(() => window.scrollTo(0, returnTo)) }
  if (editing) return <ExerciseEditor initial={editing.ex} isNew={editing.isNew} onBack={back} />
  return (
    <>
      <header className="top">
        <div className="row between">
          <h1>Exercises</h1>
          <button type="button" className="pill" onClick={() => edit({
            id: newId(), name: '', group: 'other', kind: 'weighted', perSide: false, range: DEFAULT_RANGE.weighted, increment: 2.5, restSec: 90, archived: false,
          }, true)}>New exercise</button>
        </div>
      </header>
      {byGroup(exercises).map((g) => (
        <section key={g.value} className="panel">
          <h2>{g.label}</h2>
          <ul className="list">
            {g.exercises.map((e) => (
              <li key={e.id}><button type="button" onClick={() => edit(e, false)}>
                <span className="grow"><b>{e.name}</b><span className="sub">{e.archived ? 'Hidden · ' : ''}{e.range.min}–{e.range.max} {unitOf(e.kind)}
                  {e.kind !== 'mobility' && ` · ${e.increment} kg steps`}{e.restSec > 0 && ` · ${e.restSec} s rest`}</span></span>
                <span className="edit">Edit</span>
              </button></li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
