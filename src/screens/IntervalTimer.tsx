import { useEffect, useRef, useState } from 'react'
import { PHASE_LABEL, stepAt, workoutFor } from '../cardioPlan'
import { clock } from '../format'
import { beep, elapsedOf, setRun, unlockAudio, useNow, useRun } from '../stores'
import { useWakeLock } from '../ui'

/** Full-screen interval timer. Works from the start time, so locking or reloading the phone doesn't lose the place. */
export function IntervalTimer() {
  const run = useRun()
  const active = run !== null && run.endedSec === undefined
  const ticking = active && run.pausedAt === undefined
  const now = useNow(ticking, 200)
  const [ending, setEnding] = useState(false)
  useWakeLock(ticking)

  const workout = workoutFor(run?.week ?? 1, run?.slot ?? 'machine')
  const total = workout.minutes * 60
  const elapsed = run ? elapsedOf(run, now) : 0
  const at = active ? stepAt(workout.steps, elapsed) : undefined
  const index = at?.index ?? -1
  const count = at && at.left <= 3 ? Math.ceil(at.left) : 0
  const last = useRef(-1)

  // Short ticks for the last three seconds, then a high double beep for hard work or a low one for easy.
  useEffect(() => { if (ticking && count > 0) beep(660, 1, 0.08) }, [ticking, count])
  useEffect(() => {
    if (ticking && index >= 0 && last.current >= 0 && index !== last.current) {
      const phase = workout.steps[index].phase
      if (phase === 'hard' || phase === 'steady') beep(1040, 2)
      else beep(520, 1, 0.4)
    }
    last.current = active ? index : -1
  }, [ticking, active, index, workout.steps])
  const over = active && !at
  useEffect(() => {
    if (!over) return
    beep(880, 3)
    setRun({ ...run!, endedSec: Math.max(0, total - run!.skippedSec) })
  }, [over, run, total])
  useEffect(() => { if (!active) setEnding(false) }, [active])
  const dialog = useRef<HTMLDivElement>(null)
  useEffect(() => { if (active) dialog.current?.focus() }, [active])

  if (!active || !at) return null
  const step = workout.steps[at.index]
  const next = workout.steps[at.index + 1]
  const paused = run.pausedAt !== undefined
  const work = step.phase === 'hard' || step.phase === 'steady'
  const rounds = workout.steps.filter((s) => s.phase === step.phase).length
  const round = workout.steps.slice(0, at.index + 1).filter((s) => s.phase === step.phase).length

  return (
    <div className={`interval ${work ? 'work' : ''}`} ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Interval timer">
      <p className="interval-top"><span>{workout.machine}, week {run.week}</span><span>{clock(Math.max(0, total - elapsed))} left</span></p>
      <div className="interval-bar" aria-hidden="true"><i style={{ width: `${(elapsed / total) * 100}%` }} /></div>
      <div className="interval-main">
        <h1>{PHASE_LABEL[step.phase]}</h1>
        <p className="interval-clock" role="timer">{clock(Math.ceil(at.left))}</p>
        <p className="interval-effort">{work && `Round ${round} of ${rounds}, `}{work ? 'effort' : 'Effort'} {step.effort} out of 10</p>
        <p className="interval-next">{paused ? 'Paused' : next ? `Next: ${PHASE_LABEL[next.phase].toLowerCase()}, ${clock(next.seconds)}` : 'Last part'}</p>
      </div>
      {ending ? (
        <div className="interval-buttons two">
          <button type="button" onClick={() => setEnding(false)}>Keep going</button>
          <button type="button" className="solid" onClick={() => {
            const trained = elapsed - run.skippedSec
            setRun(trained < 30 ? null : { ...run, endedSec: trained }) // a false start isn't a workout
          }}>End workout</button>
        </div>
      ) : (
        <div className="interval-buttons">
          <button type="button" onClick={() => setEnding(true)}>End</button>
          <button type="button" className="solid" onClick={() => {
            unlockAudio()
            setRun(paused
              ? { ...run, startedAt: run.startedAt + (Date.now() - run.pausedAt!), pausedAt: undefined }
              : { ...run, pausedAt: Date.now() })
          }}>{paused ? 'Resume' : 'Pause'}</button>
          <button type="button" onClick={() => setRun({ ...run, startedAt: run.startedAt - at.left * 1000, skippedSec: run.skippedSec + at.left })}>Skip</button>
        </div>
      )}
    </div>
  )
}
