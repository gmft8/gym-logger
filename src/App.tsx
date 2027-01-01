import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { db, setFinished } from './db'
import { addDays, DAY_NAMES, localDate, longDate, weekdayOf } from './dates'
import type { Session } from './model'
import { clearSaveError, save, useNow, useRun, useSaveError } from './stores'
import { weekDays, type WeekDay } from './week'
import { RestBar } from './ui'
import { SessionScreen } from './screens/SessionScreen'
import { IntervalTimer } from './screens/IntervalTimer'
import { PlanScreen } from './screens/PlanScreen'
import { ExercisesScreen } from './screens/ExercisesScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { backupAge, DataScreen } from './screens/DataScreen'

type Tab = 'today' | 'plan' | 'exercises' | 'history' | 'data'
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: 'Today', icon: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12' },
  { id: 'plan', label: 'Plan', icon: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'exercises', label: 'Exercises', icon: 'M4 5h5v5H4zM4 14h5v5H4zM13 7.5h7M13 16.5h7' },
  { id: 'history', label: 'History', icon: 'M4 19V5M4 19h16M8 15l4-5 3 3 5-7' },
  { id: 'data', label: 'Data', icon: 'M12 4v11M8 11l4 4 4-4M4 19h16' },
]
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent)
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const TWELVE_HOURS = 12 * 3_600_000

/** The session picked by hand, valid for that day. Kept while you look at other tabs. */
type Chosen = { on: string; date: string; weekday: number } | null

function Today({ chosen, setChosen, onData, onOpen }: { chosen: Chosen; setChosen: (c: Chosen) => void; onData: () => void; onOpen: (s: Session) => void }) {
  const now = useNow(true, 60_000)
  const today = localDate(new Date(now))
  const run = useRun()
  const [picking, setPicking] = useState(false)
  const data = useLiveQuery(async () => {
    const [recent, plan, settings, first, sets, cardio] = await Promise.all([
      db.sessions.where('date').aboveOrEqual(addDays(today, -14)).toArray(), db.plan.orderBy('weekday').toArray(),
      db.settings.get('settings'), db.sessions.orderBy('date').first(), db.sets.toArray(), db.cardio.toArray(),
    ])
    return { recent, plan, settings, first, logged: new Set([...sets, ...cardio].map((x) => x.sessionId)) }
  }, [today])
  if (!data) return null

  const latest = (l: Session[]) => [...l].sort((a, b) => a.startedAt - b.startedAt).at(-1)
  // A session that runs past midnight stays open; otherwise today's latest one, then today's plan.
  const active = latest(data.recent.filter((s) => !s.finishedAt && s.date <= today && now - s.startedAt < TWELVE_HOURS))
    ?? latest(data.recent.filter((s) => s.date === today))
  // A workout being timed isn't saved yet, so after a reload the timer says which session it belongs to.
  const timed = run && run.sessionId.startsWith(today) ? { date: today, weekday: Number(run.sessionId.slice(-1)) } : undefined
  const current = chosen?.on === today ? chosen : timed ?? active ?? { date: today, weekday: weekdayOf(today) }
  const unfinished = data.recent.filter((s) => !s.finishedAt && s.date < today && data.logged.has(s.id) && !(s.date === current.date && s.weekday === current.weekday))
  const pick = (weekday: number) => { setChosen({ on: today, date: today, weekday }); setPicking(false); window.scrollTo(0, 0) }
  const states = weekDays(data.plan, data.recent, today)
  const age = backupAge(data.settings?.lastBackupAt ?? data.first?.startedAt, now)

  return (
    <>
      {isIos && !installed && <p className="banner">Add this app to your Home Screen before you log anything (Share, then Add to Home Screen). The installed app keeps its own data, separate from Safari.</p>}
      {!data.first && (
        <div className="banner row"><span className="grow">New phone, or reinstalled? You can restore a backup.</span>
          <button type="button" className="pill" onClick={onData}>Restore</button></div>
      )}
      {unfinished.map((s) => (
        <div key={s.id} className="banner row">
          <button type="button" className="grow open" onClick={() => onOpen(s)}>{s.planSnapshot.title} on {longDate(s.date)} isn't finished. <u>Open</u></button>
          <button type="button" className="pill" onClick={() => save(setFinished(s.id, true))}>Mark finished</button>
        </div>
      ))}
      {age !== undefined && age >= 7 && data.logged.size > 0 && (
        <div className="banner row"><span className="grow">{data.settings?.lastBackupAt ? `Last backup was ${age} days ago.` : 'You have no backup yet.'}</span>
          <button type="button" className="pill" onClick={onData}>Back up</button></div>
      )}
      {picking ? (
        <>
          <header className="top"><button type="button" className="link back" onClick={() => setPicking(false)}>‹ Back</button><h1>Choose a session</h1></header>
          <section className="panel"><ul className="list">
            {data.plan.filter((d) => !d.isRest).map((d) => (
              <li key={d.weekday}><button type="button" onClick={() => pick(d.weekday)}>
                <span className="dayname">{DAY_NAMES[d.weekday].slice(0, 3)}</span>
                <b className="grow">{d.title}</b>
                <PickState day={states.find((x) => x.weekday === d.weekday)!} />
              </button></li>
            ))}
          </ul></section>
        </>
      ) : <SessionScreen date={current.date} weekday={current.weekday} onPick={pick} onChoose={() => { setPicking(true); window.scrollTo(0, 0) }} />}
    </>
  )
}

const PickState = ({ day }: { day: WeekDay }) =>
  day.state === 'done' ? <span className="count done">✓ Done</span>
    : <span className="count">{day.state === 'started' ? 'Started' : day.isToday ? 'Today' : ''}</span>

export function App() {
  const [tab, setTab] = useState<Tab>('today')
  const [past, setPast] = useState<Session | null>(null)
  const [chosen, setChosen] = useState<Chosen>(null)
  const historyAt = useRef(0)
  const run = useRun()
  const timing = run !== null && run.endedSec === undefined
  const error = useSaveError()
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Home Screen apps can stay open for days, so look for updates when they come back.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) reg?.update().catch(() => {})
      })
    },
  })
  useEffect(() => { void navigator.storage?.persist?.() }, [])
  // The Log button sticks just above the dock, whose height changes with the rest timer.
  const dock = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = dock.current
    if (!el) return
    const o = new ResizeObserver(() => document.documentElement.style.setProperty('--dock', `${el.offsetHeight}px`))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  const openPast = (s: Session) => { historyAt.current = tab === 'history' ? window.scrollY : 0; setTab('history'); setPast(s); window.scrollTo(0, 0) }
  // Back to the same place in the list.
  const closePast = () => { setPast(null); requestAnimationFrame(() => window.scrollTo(0, historyAt.current)) }
  const go = (t: Tab) => { setTab(t); setPast(null); window.scrollTo(0, 0) }

  return (
    <>
      <main inert={timing}>
        {needRefresh && <div className="banner row"><span className="grow">An update is ready.</span>
          <button type="button" className="pill" onClick={() => updateServiceWorker(true)}>Update</button></div>}
        {tab === 'today' && <Today chosen={chosen} setChosen={setChosen} onData={() => go('data')} onOpen={openPast} />}
        {tab === 'plan' && <PlanScreen />}
        {tab === 'exercises' && <ExercisesScreen />}
        {tab === 'history' && past && <SessionScreen date={past.date} weekday={past.weekday} onBack={closePast} />}
        {/* Stays in place behind an open session, so its choices are still there on the way back. */}
        {tab === 'history' && <div className="stack" hidden={past !== null}><HistoryScreen onOpen={openPast} /></div>}
        {tab === 'data' && <DataScreen />}
      </main>
      <IntervalTimer />
      <div className="dock" ref={dock} inert={timing}>
        {error && <div className="save-error" role="alert"><span className="grow">{error}</span><button type="button" onClick={clearSaveError}>OK</button></div>}
        <RestBar />
        <nav>
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.icon} /></svg>{t.label}
            </button>
          ))}
        </nav>
      </div>
    </>
  )
}
