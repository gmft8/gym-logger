import { useEffect, useRef, useState, type ReactNode } from 'react'
import { beep, setRest, useNow, useRest } from './stores'
import { clock } from './format'
import { GROUPS, type Exercise } from './model'

const tidy = (n: number) => Math.round(n * 1000) / 1000
const parse = (s: string) => {
  const n = Number(s.replace(',', '.').trim())
  return s.trim() === '' || !Number.isFinite(n) || n < 0 ? undefined : n
}

export function NumberField(p: {
  label: string; unit?: string; value: number | undefined; step: number; integer?: boolean
  max?: number; placeholder?: string; /** First value when a button is tapped on an empty field. */ start?: number; onChange: (v: number | undefined) => void; extra?: ReactNode
}) {
  const [text, setText] = useState<string | null>(null)
  const shown = text ?? (p.value === undefined ? '' : String(tidy(p.value)))
  const clamp = (n: number) => Math.min(p.max ?? Infinity, Math.max(0, tidy(n)))
  const nudge = (dir: 1 | -1) => { setText(null); p.onChange(clamp(p.value === undefined && p.start !== undefined ? p.start : (p.value ?? 0) + dir * p.step)) }
  return (
    <div className="field">
      <div className="field-label"><span>{p.label}{p.unit && <small> {p.unit}</small>}</span>{p.extra}</div>
      <div className="stepper">
        <button type="button" onClick={() => nudge(-1)} aria-label={`Less ${p.label}`}>−</button>
        <input
          aria-label={p.label} inputMode={p.integer ? 'numeric' : 'decimal'} autoComplete="off"
          value={shown} placeholder={p.placeholder ?? '–'}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setText(e.target.value)
            const n = parse(e.target.value)
            p.onChange(n === undefined ? undefined : clamp(p.integer ? Math.round(n) : n))
          }}
          onBlur={() => setText(null)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        />
        <button type="button" onClick={() => nudge(1)} aria-label={`More ${p.label}`}>+</button>
      </div>
    </div>
  )
}

export function Choices<T extends string | number>(p: {
  label: string; hint?: string; options: { value: T; label: string }[]; value: T | undefined
  onChange: (v: T | undefined) => void; clearable?: boolean; columns?: number
}) {
  return (
    <div className="field" role="group" aria-label={p.label}>
      <div className="field-label"><span>{p.label}{p.hint && <small> {p.hint}</small>}</span></div>
      <div className="choices" style={p.columns ? { display: 'grid', gridTemplateColumns: `repeat(${p.columns}, minmax(0, 1fr))` } : undefined}>
        {p.options.map((o) => (
          <button key={o.value} type="button" aria-pressed={p.value === o.value}
            onClick={() => p.onChange(p.clearable && p.value === o.value ? undefined : o.value)}>{o.label}</button>
        ))}
      </div>
    </div>
  )
}

/** Destructive actions need a second tap. */
export function ConfirmButton(p: { label: string; confirm: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const id = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(id)
  }, [armed])
  return (
    <button type="button" className={`btn danger ${armed ? 'armed' : ''} ${p.className ?? ''}`}
      onClick={() => { if (armed) { setArmed(false); p.onConfirm() } else setArmed(true) }}>
      {armed ? p.confirm : p.label}
    </button>
  )
}

/** Keeps the screen on while active, where the phone allows it. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    let lock: WakeLockSentinel | undefined
    let stopped = false
    const request = async () => {
      try {
        const l = await navigator.wakeLock?.request('screen')
        if (stopped) void l?.release()
        else lock = l
      } catch { /* not allowed, e.g. in Low Power Mode */ }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void request() }
    void request()
    document.addEventListener('visibilitychange', onVisible)
    return () => { stopped = true; document.removeEventListener('visibilitychange', onVisible); void lock?.release() }
  }, [active])
}

export function RestBar() {
  const rest = useRest()
  const now = useNow(rest !== null)
  const wasRunning = useRef(false)
  const left = rest ? (rest.endsAt - now) / 1000 : 0
  const running = rest !== null && left > 0

  useEffect(() => {
    if (wasRunning.current && !running && rest && left > -2) beep()
    wasRunning.current = running
  }, [running, rest, left])

  useWakeLock(running)

  if (!rest) return null
  return (
    <div className={`rest ${running ? '' : 'over'}`} role="timer">
      <div className="rest-text">
        <strong>{running ? clock(Math.ceil(left)) : `Go · ${clock(-left)} over`}</strong>
        <span>{running ? (rest.saved ? `Saved ${rest.saved}` : `Rest · ${rest.label}`) : rest.label}</span>
      </div>
      <button type="button" onClick={() => setRest({ ...rest, endsAt: Math.max(rest.endsAt, Date.now()) + 30_000 })}>+30 s</button>
      <button type="button" onClick={() => setRest(null)}>{running ? 'Skip' : 'Done'}</button>
    </div>
  )
}

/** Exercises under their group headings, by name, hidden ones last. Empty groups are left out. */
export const byGroup = (exercises: Exercise[]) =>
  GROUPS.map((g) => ({
    ...g,
    exercises: exercises.filter((e) => e.group === g.value)
      .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name)),
  })).filter((g) => g.exercises.length > 0)

/** The grouped contents of an exercise dropdown. */
export const ExerciseOptions = ({ exercises }: { exercises: Exercise[] }) =>
  byGroup(exercises).map((g) => (
    <optgroup key={g.value} label={g.label}>
      {g.exercises.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
    </optgroup>
  ))
