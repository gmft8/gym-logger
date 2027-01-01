import { useEffect, useRef, useState } from 'react'
import { MACHINE_TIPS, PLAN_WEEKS, workoutFor, type Workout } from '../cardioPlan'
import { db, logCardio, sessionIdOf, type SessionRef } from '../db'
import { describeCardio } from '../format'
import type { CardioEntry, CardioSlot, CardioValues, Intensity } from '../model'
import { save, setRun, unlockAudio, useRun } from '../stores'
import { Choices, ConfirmButton, NumberField } from '../ui'
import { shortDate } from '../dates'

const TYPES = ['Treadmill', 'StairMaster', 'Peloton', 'Run', 'Bike', 'Row', 'Walk', 'Elliptical', 'Swim', 'Ski erg', 'Other']
export const INTENSITY: Record<Intensity, string> = { intense: 'Intense cardio', zone2: 'Zone 2 cardio' }

function CardioForm({ value, onChange }: { value: CardioValues; onChange: (v: CardioValues) => void }) {
  const set = (patch: Partial<CardioValues>) => onChange({ ...value, ...patch })
  const effort = Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))
  return (
    <div className="setform">
      <Choices label="Type" options={TYPES.map((t) => ({ value: t, label: t }))} value={value.type}
        onChange={(type) => type && set({ type })} />
      <NumberField label="Duration" unit="min" step={1} value={value.durationSec ? value.durationSec / 60 : undefined}
        onChange={(v) => set({ durationSec: Math.round((v ?? 0) * 60) })} />
      <NumberField label="Distance" unit="km" step={0.5} value={value.distanceKm} onChange={(distanceKm) => set({ distanceKm })} />
      <NumberField label="Average heart rate" unit="bpm" integer step={1} max={250} value={value.avgHr} onChange={(avgHr) => set({ avgHr })} />
      <Choices label="Effort" hint="1 easy, 10 all-out" options={effort} value={value.effort} clearable onChange={(e) => set({ effort: e })} />
      <input className="text" aria-label="Cardio note" placeholder="Note" value={value.notes ?? ''}
        onChange={(e) => set({ notes: e.target.value || undefined })} />
    </div>
  )
}

/** The shape of the workout: width is time, height is effort. */
function WorkoutShape({ workout }: { workout: Workout }) {
  const height = { warmup: 35, easy: 30, moderate: 55, steady: 70, hard: 100, cooldown: 25 }
  return (
    <div className="shape" aria-hidden="true">
      {workout.steps.map((s, i) => (
        <i key={i} className={s.phase} style={{ flexGrow: s.seconds, height: `${height[s.phase]}%` }} />
      ))}
    </div>
  )
}

export function CardioCard(p: {
  plan?: { week: number; slot: CardioSlot }
  intensity: Intensity; sessionRef: SessionRef; entries: CardioEntry[]; previous?: { date: string; entry: CardioEntry }
  open: boolean; onToggle: () => void
}) {
  const run = useRun()
  const [slot, setSlot] = useState<CardioSlot | null>(null)
  const [own, setOwn] = useState(false)
  // One planned session at a time: once something is logged, more entries are extras.
  const offered = p.plan && p.entries.length === 0 ? { week: p.plan.week, slot: slot ?? p.plan.slot } : undefined
  const plan = own ? undefined : offered
  const workout = plan && workoutFor(plan.week, plan.slot)
  const timed = plan && run?.endedSec !== undefined && run.sessionId === sessionIdOf(p.sessionRef)
    && run.week === plan.week && run.slot === plan.slot ? Math.round(run.endedSec / 30) * 30 : undefined
  const blank: CardioValues = workout
    ? { type: workout.machine, intensity: p.intensity, durationSec: timed ?? workout.minutes * 60 }
    : { type: p.previous?.entry.type ?? 'Treadmill', intensity: p.intensity, durationSec: 0 }
  const [draft, setDraft] = useState<CardioValues | null>(null)
  const [editing, setEditing] = useState<CardioEntry | null>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const value = draft ?? blank
  useEffect(() => { if (timed !== undefined) setDraft((d) => d && { ...d, durationSec: timed }) }, [timed])
  const done = p.entries.length > 0

  return (
    <section id={`card-${p.intensity}`} className={`card ${p.open ? 'open' : ''}`}>
      <button type="button" className="card-head" aria-expanded={p.open} onClick={p.onToggle}>
        <span className="grow">
          <span className="card-title">{INTENSITY[p.intensity]}</span>
          <span className="sub">{p.previous
            ? `Last ${shortDate(p.previous.date)}: ${p.previous.entry.type}, ${describeCardio(p.previous.entry)}` : 'No previous result'}</span>
        </span>
        <span className={`count ${done ? 'done' : ''}`}>{done ? '✓ 1/1' : '0/1'}</span>
      </button>
      {p.open && (
        <div className="card-body">
          {p.entries.length > 0 && (
            <ol className="sets">
              {p.entries.map((c) => editing?.id === c.id ? (
                <li key={c.id} className="editing">
                  <CardioForm value={editing} onChange={(v) => setEditing({ ...editing, ...v })} />
                  <div className="row">
                    <button type="button" className="btn primary" disabled={!editing.durationSec}
                      onClick={async () => { if ((await save(db.cardio.put(editing))).ok) setEditing(null) }}>Save changes</button>
                    <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                  <ConfirmButton label="Delete cardio" confirm="Tap again to delete" onConfirm={async () => {
                    if ((await save(db.cardio.delete(c.id))).ok) setEditing(null)
                  }} />
                </li>
              ) : (
                <li key={c.id}>
                  <button type="button" onClick={() => setEditing(c)} aria-label={`Edit ${c.type}`}>
                    <span className="setno">{c.type}</span>
                    <span className="grow">{describeCardio(c)}{c.plan && <small>Cardio plan, week {c.plan.week}</small>}{c.notes && <small>{c.notes}</small>}</span>
                    <span className="edit">Edit</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {!editing && (
            <>
              {offered && (
                <div className="choices" role="group" aria-label="Session">
                  {(['machine', 'bike'] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={!own && offered.slot === s}
                      onClick={() => { setSlot(s); setOwn(false); setDraft(null) }}>{workoutFor(offered.week, s).machine}</button>
                  ))}
                  <button type="button" aria-pressed={own} onClick={() => { setOwn(true); setDraft(null) }}>Off plan</button>
                </div>
              )}
              {plan && workout && (
                <div className="suggest">
                  <span className="sub">Cardio week {plan.week} of {PLAN_WEEKS}, {workout.minutes} min</span>
                  <strong>{workout.title}</strong>
                  <WorkoutShape workout={workout} />
                  <p>{workout.steps[0].seconds / 60} min warm-up, {workout.steps.at(-1)!.seconds / 60} min cool-down. {
                    plan.slot === 'bike' && plan.week <= 2 ? 'Steady is 6 out of 10: short sentences.' : `Hard is ${plan.week <= 6 ? 7 : 8} out of 10: only a few words at a time.`}</p>
                  <p className="sub">{MACHINE_TIPS[workout.machine]}</p>
                  {timed !== undefined && <p><b>Workout finished.</b> Add your heart rate and effort, then log it.</p>}
                  <button type="button" className={timed === undefined ? 'btn big finish' : 'btn small'} onClick={() => {
                        unlockAudio()
                        setRun({ ...plan, sessionId: sessionIdOf(p.sessionRef), startedAt: Date.now(), skippedSec: 0 })
                      }}>{timed === undefined ? 'Start timer' : 'Restart timer'}</button>
                </div>
              )}
              <CardioForm key={p.entries.length} value={value} onChange={setDraft} />
              <button type="button" className={`btn big stick ${plan && timed === undefined ? '' : 'primary'}`} disabled={!value.durationSec || busy} onClick={async () => {
                if (lock.current) return
                lock.current = true
                setBusy(true)
                if ((await save(logCardio(p.sessionRef, plan ? { ...value, plan } : value))).ok) { setDraft(null); if (timed !== undefined) setRun(null) }
                setTimeout(() => { lock.current = false; setBusy(false) }, 500)
              }}>{value.durationSec ? (plan && timed === undefined ? 'Log without timer' : 'Log cardio') : 'Enter the duration'}</button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
