import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { DEFAULT_WEEKLY_GOAL, medals, streak } from '../awards'
import { db } from '../db'
import { addDays, localDate, longDate, shortDate } from '../dates'
import { describeSets, num } from '../format'
import type { Session } from '../model'
import { exerciseSeries, METRICS, metricsFor, weeklySummary, type Metric } from '../stats'
import { ExerciseOptions } from '../ui'
import { MedalPanel, StreakPanel } from './Awards'
import { LineChart, WeekBars } from './Charts'

const RANGES = [{ days: 90, label: '3 months' }, { days: 365, label: '1 year' }, { days: 0, label: 'All' }]

export function HistoryScreen({ onOpen }: { onOpen: (s: Session) => void }) {
  const data = useLiveQuery(async () => {
    const [sessions, sets, cardio, exercises, plan, settings] = await Promise.all([
      db.sessions.toArray(), db.sets.toArray(), db.cardio.toArray(), db.exercises.toArray(), db.plan.toArray(), db.settings.get('settings'),
    ])
    return { sessions, sets, cardio, exercises, plan, settings }
  })
  const [exId, setExId] = useState('')
  const [metric, setMetric] = useState<Metric | null>(null)
  const [range, setRange] = useState(90)
  const [shown, setShown] = useState(20)
  if (!data) return null

  const today = localDate()
  const planned = data.plan.filter((d) => !d.isRest).length
  const goal = data.settings?.weeklyGoal ?? DEFAULT_WEEKLY_GOAL
  const weeks = weeklySummary(data.sessions, data.sets, data.cardio, today, 12)
  const now = weeks.at(-1)!
  const recent = [...data.sessions].sort((a, b) => (a.date === b.date ? b.startedAt - a.startedAt : a.date < b.date ? 1 : -1))

  const used = new Set(data.sets.filter((s) => !s.warmup).map((s) => s.exerciseId))
  const options = data.exercises.filter((e) => used.has(e.id)).sort((a, b) => a.name.localeCompare(b.name))
  const ex = options.find((e) => e.id === exId) ?? options[0]
  const metrics = ex ? metricsFor(ex.kind) : []
  const m = metric && metrics.includes(metric) ? metric : metrics[0]
  const from = range ? addDays(today, -range) : ''
  const points = ex ? exerciseSeries(ex, m, data.sessions, data.sets).filter((p) => p.date >= from) : []

  return (
    <>
      <header className="top"><h1>History</h1></header>
      <StreakPanel streak={streak(data.sessions, goal, today)} />
      <MedalPanel medals={medals({ ...data, goal, planned, today })} today={today} />
      <section className="panel">
        <h2>This week</h2>
        <p className="hero">{now.completed} <span>of {planned} sessions completed</span></p>
        <p className="sub">{now.sets} working sets, {Math.round(now.cardioMin)} min cardio</p>
        <h3>Last 12 weeks</h3>
        <WeekBars weeks={weeks} planned={planned} />
      </section>

      <section className="panel">
        <h2>Exercise progress</h2>
        {!ex ? <p className="sub">Log your first sets and the chart appears here.</p> : (
          <>
            <select className="btn" aria-label="Exercise" value={ex.id} onChange={(e) => setExId(e.target.value)}>
              <ExerciseOptions exercises={options} />
            </select>
            <div className="choices" role="group" aria-label="Period">
              {RANGES.map((r) => <button key={r.days} type="button" aria-pressed={range === r.days} onClick={() => setRange(r.days)}>{r.label}</button>)}
            </div>
            {metrics.length > 1 && (
              <div className="choices" role="group" aria-label="Measure">
                {metrics.map((k) => <button key={k} type="button" aria-pressed={m === k} onClick={() => setMetric(k)}>{METRICS[k].label}</button>)}
              </div>
            )}
            {points.length === 0 ? <p className="sub">Nothing in this period.</p> : (
              <>
                <LineChart key={`${ex.id}${m}${range}`} points={points} unit={METRICS[m].unit} label={`${ex.name}, ${METRICS[m].label}`}
                  describe={(p) => describeSets(ex, p.sets)} />
                {m === 'load' && ex.kind === 'bodyweight' && <p className="sub">0 is bodyweight only; below 0 is assisted.</p>}
                <details>
                  <summary>Show as table</summary>
                  <table>
                    <thead><tr><th>Date</th><th>{METRICS[m].label}</th><th>Sets</th></tr></thead>
                    <tbody>{[...points].reverse().map((p, i) => (
                      <tr key={i}><td>{shortDate(p.date)}</td><td>{num(p.value)} {METRICS[m].unit}</td><td>{describeSets(ex, p.sets)}</td></tr>
                    ))}</tbody>
                  </table>
                </details>
              </>
            )}
          </>
        )}
      </section>

      <section className="panel">
        <h2>Sessions</h2>
        {recent.length === 0 && <p className="sub">No sessions yet.</p>}
        <ul className="list">
          {recent.slice(0, shown).map((s) => {
            const sets = data.sets.filter((x) => x.sessionId === s.id && !x.warmup).length
            const min = data.cardio.filter((c) => c.sessionId === s.id).reduce((t, c) => t + c.durationSec / 60, 0)
            return (
              <li key={s.id}>
                <button type="button" onClick={() => onOpen(s)}>
                  <span className="grow"><b>{s.planSnapshot.title}</b>
                    <span className="sub">{longDate(s.date)} · {[sets && `${sets} sets`, min && `${Math.round(min)} min cardio`].filter(Boolean).join(', ') || 'empty'}</span></span>
                  <span className={s.finishedAt ? 'count done' : 'count'}>{s.finishedAt ? '✓ Done' : 'Open'}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {recent.length > shown && <button type="button" className="btn" onClick={() => setShown(shown + 40)}>Show more</button>}
      </section>
    </>
  )
}
