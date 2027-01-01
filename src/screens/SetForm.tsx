import { useEffect, useRef, useState } from 'react'
import { measureOf, type Exercise, type SetValues } from '../model'
import { Choices, NumberField } from '../ui'

export const RIR_OPTIONS = [0, 1, 2, 3, 4, 5].map((n) => ({ value: n, label: n === 5 ? '5+' : String(n) }))

/** What is still missing before a set can be saved, or undefined when it is ready. */
export function missing(ex: Exercise, v: SetValues): string | undefined {
  if ((ex.kind === 'weighted' || ex.kind === 'carry') && v.loadKg === undefined) return 'Enter the weight'
  const m = measureOf(ex.kind)
  if (v[m] === undefined || (v[m] === 0 && m !== 'reps')) return m === 'reps' ? 'Enter the reps' : m === 'seconds' ? 'Enter the time' : 'Enter the distance'
}

function Stopwatch({ onStop }: { onStop: (sec: number) => void }) {
  const [start, setStart] = useState<number | null>(null)
  const [, tick] = useState(0)
  useEffect(() => {
    if (start === null) return
    const id = setInterval(() => tick((n) => n + 1), 200)
    return () => clearInterval(id)
  }, [start])
  const sec = start === null ? 0 : Math.floor((Date.now() - start) / 1000)
  return (
    <button type="button" className={`pill ${start !== null ? 'on' : ''}`}
      onClick={() => { if (start === null) setStart(Date.now()); else { onStop(sec); setStart(null) } }}>
      {start === null ? 'Start timer' : `Stop · ${sec} s`}
    </button>
  )
}

export function SetForm({ ex, value, onChange, needsRir = true }: { ex: Exercise; value: SetValues; onChange: (v: SetValues) => void; needsRir?: boolean }) {
  const set = (patch: SetValues) => onChange({ ...value, ...patch })
  const [assisted, setAssisted] = useState((value.loadKg ?? 0) < 0)
  // Follow the value when a prefill or suggestion changes it from outside.
  const lastLoad = useRef(value.loadKg)
  if (lastLoad.current !== value.loadKg) {
    lastLoad.current = value.loadKg
    if ((value.loadKg ?? 0) < 0 && !assisted) setAssisted(true)
    if ((value.loadKg ?? 0) > 0 && assisted) setAssisted(false)
  }
  const [noteOpen, setNoteOpen] = useState(false)
  const m = measureOf(ex.kind)
  const body = ex.kind === 'bodyweight'
  const step = ex.increment || 2.5
  const sign = body && assisted ? -1 : 1
  const side = ex.perSide ? 'each side' : ''

  return (
    <div className="setform">
      {ex.kind !== 'mobility' && (
        <NumberField
          label={body ? (assisted ? 'Assistance' : 'Added load') : 'Weight'}
          unit={(ex.perSide && ex.kind === 'weighted') || ex.kind === 'carry' ? 'kg, one hand' : 'kg'}
          value={value.loadKg === undefined ? (ex.kind === 'hold' || body ? 0 : undefined) : Math.abs(value.loadKg)}
          step={step}
          onChange={(v) => set({ loadKg: v === undefined ? (body || ex.kind === 'hold' ? 0 : undefined) : v === 0 ? 0 : v * sign })}
          extra={body && (
            <button type="button" className="pill" onClick={() => {
              setAssisted(!assisted)
              if (value.loadKg) { lastLoad.current = -value.loadKg; set({ loadKg: -value.loadKg }) }
            }}>{assisted ? 'Switch to added' : 'Switch to assisted'}</button>
          )}
        />
      )}
      <NumberField
        label={m === 'reps' ? 'Reps' : m === 'seconds' ? 'Time' : 'Distance'}
        unit={[m === 'seconds' ? 's' : m === 'metres' ? 'm' : '', side].filter(Boolean).join(', ')}
        value={value[m]} integer step={m === 'reps' ? 1 : ex.kind === 'mobility' ? 30 : 5}
        onChange={(v) => set({ [m]: v })}
        extra={m === 'seconds' && <Stopwatch onStop={(s) => set({ seconds: s })} />}
      />
      {ex.kind !== 'mobility' && (
        <Choices label={m === 'reps' ? 'Reps in reserve' : 'Left in reserve'} hint={needsRir && value.rir === undefined && !value.warmup ? 'needed for increases' : m === 'reps' ? '' : '0 = nothing left'}
          columns={6} options={RIR_OPTIONS} value={value.rir} clearable onChange={(rir) => set({ rir })} />
      )}
      <div className="row wrap">
        {ex.kind !== 'mobility' && (
          <button type="button" className="pill" aria-pressed={!!value.warmup}
            onClick={() => set({ warmup: value.warmup ? undefined : true })}>Warm-up set</button>
        )}
        {!noteOpen && !value.notes && <button type="button" className="pill" onClick={() => setNoteOpen(true)}>Add note</button>}
      </div>
      {(noteOpen || value.notes) && (
        <input className="text" aria-label="Set note" placeholder="Note for this set" value={value.notes ?? ''}
          onChange={(e) => set({ notes: e.target.value || undefined })} />
      )}
    </div>
  )
}
