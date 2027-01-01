/** Where you are in the week and in a session. Pure functions of the plan and the log. */
import { addDays, DAY_NAMES, mondayOf, weekdayOf } from './dates'
import type { PlanDay, Session } from './model'

export type DayState = 'done' | 'started' | 'rest' | 'open'
export interface WeekDay { weekday: number; title: string; state: DayState; isToday: boolean }

/** This week's plan. A workout counts for its own plan day, so Tuesday's done on Wednesday ticks Tuesday. */
export function weekDays(plan: PlanDay[], sessions: Session[], today: string): WeekDay[] {
  const monday = mondayOf(today)
  const mine = sessions.filter((s) => s.date >= monday && s.date <= today)
  return [...plan].sort((a, b) => a.weekday - b.weekday).map((d) => {
    const own = mine.filter((s) => s.weekday === d.weekday)
    return {
      weekday: d.weekday, title: d.title, isToday: d.weekday === weekdayOf(today),
      state: own.some((s) => s.finishedAt) ? 'done' : own.length ? 'started' : d.isRest ? 'rest' : 'open',
    }
  })
}

/** Planned days earlier this week that have nothing logged. */
export const notDone = (days: WeekDay[], today: string) =>
  days.filter((d) => d.state === 'open' && d.weekday < weekdayOf(today))

/** The next training day after today, leaving out workouts already done ahead of time this week. */
export function nextPlanned(plan: PlanDay[], sessions: Session[], today: string): { title: string; when: string } | undefined {
  const done = new Set(weekDays(plan, sessions, today).filter((d) => d.state === 'done').map((d) => d.weekday))
  for (let i = 1; i <= 7; i++) {
    const date = addDays(today, i)
    const day = plan.find((d) => d.weekday === weekdayOf(date))
    if (!day || day.isRest || (mondayOf(date) === mondayOf(today) && done.has(day.weekday))) continue
    return { title: day.title, when: i === 1 ? 'tomorrow' : DAY_NAMES[day.weekday] }
  }
}

/** The first unfinished part of a session after position `from`, then from the top. */
export const nextOpen = <T extends { done: boolean }>(parts: T[], from: number): T | undefined =>
  [...parts.slice(from + 1), ...parts.slice(0, from)].find((x) => !x.done)
