import { useLiveQuery } from 'dexie-react-hooks'
import { DEFAULT_WEEKLY_GOAL, sessionSummary, type Streak } from '../awards'
import { db } from '../db'
import { localDate } from '../dates'
import { count, describeSets } from '../format'
import { measureOf, type Session } from '../model'
import { nextPlanned } from '../week'

const streakText = ({ thisWeek, goal, current }: Streak) => thisWeek >= goal
  ? `${count(thisWeek, 'session')} this week. Goal met, ${count(current, 'week')} in a row.`
  : `${thisWeek} of ${goal} sessions this week, ${goal - thisWeek} more to reach your goal.`

/** What the session added. `onToday` also says what comes next. */
export function FinishedPanel({ session, onToday, onReopen }: { session: Session; onToday: boolean; onReopen: () => void }) {
  const data = useLiveQuery(async () => {
    const [sessions, sets, cardio, exercises, plan, settings] = await Promise.all([
      db.sessions.toArray(), db.sets.toArray(), db.cardio.toArray(), db.exercises.toArray(), db.plan.toArray(), db.settings.get('settings'),
    ])
    return { sessions, sets, cardio, exercises, plan, settings }
  })
  const today = localDate()
  const sum = data && sessionSummary(session, {
    ...data, today, goal: data.settings?.weeklyGoal ?? DEFAULT_WEEKLY_GOAL, planned: data.plan.filter((d) => !d.isRest).length,
  })
  const next = onToday && data ? nextPlanned(data.plan, data.sessions, today) : undefined
  return (
    <section className="panel finished" role="status">
      <div className="row between">
        <h2>✓ Session complete</h2>
        <button type="button" className="pill" onClick={onReopen}>Reopen</button>
      </div>
      {sum && data && (
        <>
          <p>{[sum.sets && count(sum.sets, 'set'), sum.cardioMin && `${Math.round(sum.cardioMin)} min cardio`].filter(Boolean).join(', ') || 'Nothing logged'}</p>
          {(sum.bests.length > 0 || sum.earned.length > 0) && (
            <ul className="wins">
              {sum.earned.map((m) => <li key={m.name}><b>{m.tier} medal</b> {m.name}</li>)}
              {sum.bests.map((b) => {
                const ex = data.exercises.find((e) => e.id === b.exerciseId)!
                return <li key={b.exerciseId}><b>New best</b> {ex.name}, {describeSets(ex, [{ loadKg: b.load, [measureOf(ex.kind)]: b.amount }])}</li>
              })}
            </ul>
          )}
          {sum.streak && <p>{streakText(sum.streak)}</p>}
          {next && <p>Next: <b>{next.title}</b>, {next.when}.</p>}
        </>
      )}
    </section>
  )
}
