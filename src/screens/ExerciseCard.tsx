import { useRef, useState } from 'react'
import { deleteSet, logSet, updateSet, type SessionRef } from '../db'
import { describeSets, loadLabel, num } from '../format'
import { unitOf, type Decision, type Exercise, type SetEntry, type SetValues } from '../model'
import { prefill, suggest, type PastSession, type ProgramContext } from '../progression'
import { forgetSaved, save, startRest, unlockAudio } from '../stores'
import { shortDate } from '../dates'
import { ConfirmButton } from '../ui'
import { NextButton, type Next } from './NextButton'
import { missing, SetForm } from './SetForm'

export function ExerciseCard(p: {
  ex: Exercise; sessionRef: SessionRef; sets: SetEntry[]; past: PastSession[]; context: ProgramContext
  decision?: Decision; open: boolean; onToggle: () => void
  /** Called as a set is being logged, so this card stays open when it reaches its target. */
  onLog: () => void; next?: Next; onRemove: () => void
}) {
  const { ex, sets, past } = p
  const [draft, setDraft] = useState<SetValues | null>(null)
  const [editing, setEditing] = useState<SetEntry | null>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false) // immediate, unlike state: a fast double tap must not log twice

  const suggestion = suggest(ex, past, p.context)
  const working = sets.filter((s) => !s.warmup)
  const previous = past.at(-1)
  const value = draft ?? prefill(ex, past, suggestion, sets)
  const target = ex.kind === 'mobility' ? 1 : suggestion.sets.min
  const done = working.length >= target
  const gap = missing(ex, value)
  const showSuggestion = ex.kind !== 'mobility'
  // The load to go back to when you would rather not follow a change.
  const keep = (suggestion.action === 'increase' || suggestion.action === 'reduce') ? suggestion.currentLoad : undefined
  const overridden = p.decision && p.decision.suggestedLoad !== undefined && p.decision.chosenLoad !== p.decision.suggestedLoad

  const log = async () => {
    if (gap || lock.current) return
    lock.current = true
    unlockAudio()
    setBusy(true)
    p.onLog()
    const { ok } = await save(logSet(p.sessionRef, ex.id, value, showSuggestion
      ? { action: suggestion.action, suggestedLoad: suggestion.loadKg, reason: suggestion.reason } : undefined))
    if (ok) {
      setDraft(null)
      startRest(ex.restSec, ex.name, describeSets(ex, [value]))
      navigator.vibrate?.(30)
    }
    setTimeout(() => { lock.current = false; setBusy(false) }, 500)
  }

  // A light week doesn't decide the next weight, so it doesn't ask for RIR.
  const needsRir = suggestion.action !== 'light'
  const noRir = needsRir && value.rir === undefined && !value.warmup && ex.kind !== 'mobility'
  const logLabel = gap ?? (value.warmup ? 'Log warm-up' : ex.kind === 'mobility' ? 'Log mobility' : `Log set ${working.length + 1}${noRir ? ', no RIR' : ''}`)
  const targetText = `Target ${suggestion.sets.min === suggestion.sets.max ? suggestion.sets.min : `${suggestion.sets.min}–${suggestion.sets.max}`} sets of ${suggestion.range.min}–${suggestion.range.max} ${unitOf(ex.kind)}, ${suggestion.rirLabel} RIR`
  // Once you are under way the advice moves below the sets, so the controls fit on a small screen.
  const started = working.length > 0
  const advice = showSuggestion && (
    <div className={`suggest ${suggestion.action}`}>
      <strong>{suggestion.title}</strong>
      <p>{suggestion.reason}</p>
      {!started && <p className="sub">{targetText}</p>}
      {keep !== undefined && suggestion.loadKg !== undefined && !started && (
        <div className="row">
          {[suggestion.loadKg, keep].map((l, i) => (
            <button key={i} type="button" className="btn small" aria-pressed={(value.loadKg ?? 0) === l}
              onClick={() => setDraft({ ...value, loadKg: l })}>
              {i === 0 ? 'Use' : 'Keep'} {ex.kind === 'bodyweight' ? loadLabel(ex.kind, l) : `${num(l)} kg`}
            </button>
          ))}
        </div>
      )}
      {overridden && <p className="sub">You chose {loadLabel(ex.kind, p.decision!.chosenLoad)} instead.</p>}
    </div>
  )

  return (
    <section id={`card-${ex.id}`} className={`card ${p.open ? 'open' : ''}`}>
      <button type="button" className="card-head" aria-expanded={p.open} onClick={p.onToggle}>
        <span className="grow">
          <span className="card-title">{ex.name}</span>
          <span className="sub">{previous
            ? `Last ${shortDate(previous.date)}: ${describeSets(ex, previous.sets)}`
            : 'No previous result'}</span>
        </span>
        <span className={`count ${done ? 'done' : ''}`}>{done ? '✓ ' : ''}{working.length}/{target}<span className="hidden"> sets</span></span>
      </button>

      {p.open && (
        <div className="card-body">
          {started ? showSuggestion && <p className="sub">{targetText}</p> : advice}

          {!editing && (
            <>
              <SetForm key={sets.length} needsRir={needsRir} ex={ex} value={value} onChange={setDraft} />
              <div className="stick row">
                <button type="button" className={`btn big ${done && p.next ? '' : 'primary'}`} disabled={!!gap || busy} onClick={log}>{logLabel}</button>
                {done && p.next && <NextButton next={p.next} disabled={busy} />}
              </div>
            </>
          )}
          {sets.length > 0 && (
            <ol className="sets">
              {sets.map((s) => {
                const n = working.indexOf(s) + 1
                return editing?.id === s.id ? (
                  <li key={s.id} className="editing">
                    <SetForm ex={ex} value={editing} onChange={(v) => setEditing({ ...editing, ...v })} />
                    <div className="row">
                      <button type="button" className="btn primary" disabled={!!missing(ex, editing)}
                        onClick={async () => { if ((await save(updateSet(editing))).ok) { forgetSaved(); setEditing(null) } }}>Save changes</button>
                      <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                    <ConfirmButton label="Delete set" confirm="Tap again to delete" onConfirm={async () => {
                      if ((await save(deleteSet(s))).ok) { forgetSaved(); setEditing(null) }
                    }} />
                  </li>
                ) : (
                  <li key={s.id}>
                    <button type="button" onClick={() => setEditing(s)}>
                      <span className="setno">{s.warmup ? 'Warm-up' : `Set ${n}`}</span>
                      <span className="grow">{describeSets(ex, [s])}{s.notes && <small>{s.notes}</small>}</span>
                      <span className="edit">Edit</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}

          {started && advice}
          {sets.length === 0 && <button type="button" className="link" onClick={p.onRemove}>Remove from this session</button>}
        </div>
      )}
    </section>
  )
}
