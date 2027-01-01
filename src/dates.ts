const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date, never UTC: a late-evening session must stay on its own day. */
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Noon avoids daylight-saving edge cases. */
export const parseDate = (s: string) => new Date(`${s}T12:00:00`)

export const weekdayOf = (s: string) => parseDate(s).getDay() || 7

export const addDays = (s: string, n: number) => {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return localDate(d)
}

export const daysBetween = (a: string, b: string) =>
  Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000)

export const mondayOf = (s: string) => addDays(s, 1 - weekdayOf(s))

export const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const shortDate = (s: string) => {
  const d = parseDate(s)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
export const longDate = (s: string) => `${DAY_NAMES[weekdayOf(s)]} ${shortDate(s)}`
/** "Thu 31 Dec" */
export const dayDate = (s: string) => `${DAY_NAMES[weekdayOf(s)].slice(0, 3)} ${shortDate(s)}`
