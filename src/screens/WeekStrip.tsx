import { DAY_NAMES } from '../dates'
import type { WeekDay } from '../week'

const SAY = { done: 'done', started: 'started', rest: 'rest day', open: 'not done' }

/** The week at a glance. Tapping it opens the list of sessions. */
export function WeekStrip({ days, onOpen }: { days: WeekDay[]; onOpen: () => void }) {
  return (
    <button type="button" className="week" onClick={onOpen}
      aria-label={`This week. ${days.map((d) => `${DAY_NAMES[d.weekday]}${d.isToday ? ', today' : ''}: ${SAY[d.state]}`).join('. ')}. Choose a session`}>
      {days.map((d) => (
        <span key={d.weekday} className={`day-${d.state} ${d.isToday ? 'day-today' : ''}`} aria-hidden="true">{DAY_NAMES[d.weekday][0]}</span>
      ))}
    </button>
  )
}
