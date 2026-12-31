import { useState } from 'react'
import type { Medal, Streak } from '../awards'
import { updateSettings } from '../db'
import { daysBetween, shortDate } from '../dates'
import { num } from '../format'
import { save } from '../stores'
import { Choices } from '../ui'

const FLAME = 'M12 2c1 4 6 6.500 6 12a6 6 0 0 1-12 0c0-2.500 1.200-4 2.500-5 .2 1.500 .8 2.300 1.700 2.800C10 8.500 10.300 5 12 2z'
const GLYPHS: Record<string, string> = {
  sessions: 'M6 12.500l4 4 8-9',
  streak: FLAME,
  perfect: 'M12 4l2.400 5.200 5.600.7-4.200 3.900 1.100 5.700L12 16.700 7.100 19.500l1.100-5.700L4 9.900l5.600-.7z',
  bests: 'M12 19V6M6 11.500L12 5.500l6 6',
  cardio: 'M12 19.500C5 14.500 4 11.500 4 9.300A4 4 0 0 1 12 7.500a4 4 0 0 1 8 1.800c0 2.200-1 5.200-8 10.200z',
  carries: 'M9 9.500a3.500 3.500 0 1 1 6 0M7 9.500h10l2 9.500H5z',
}
const FILLED = new Set(['streak', 'perfect', 'cardio', 'carries'])

function MedalIcon({ medal }: { medal: Medal }) {
  return (
    <svg className={`medal ${medal.tier?.toLowerCase() ?? 'locked'}`} viewBox="0 0 64 72" aria-hidden="true">
      <path className="ribbon" d="M14 0h14l8 26H24zM50 0H36l-8 26h12z" />
      <circle className="disc" cx="32" cy="44" r="25" />
      <circle className="rim" cx="32" cy="44" r="20" />
      <path className={`glyph ${FILLED.has(medal.id) ? 'solid' : ''}`} transform="translate(17 29) scale(1.25)" d={GLYPHS[medal.id]} />
    </svg>
  )
}

export function StreakPanel({ streak: s }: { streak: Streak }) {
  const [editing, setEditing] = useState(false)
  const left = s.goal - s.thisWeek
  const message = left <= 0
    ? 'Goal met. This week counts.'
    : `${left} more ${left === 1 ? 'session' : 'sessions'} this week to ${s.current ? `make it ${s.current + 1}` : 'start a streak'}.`
  return (
    <section className="panel streak">
      <div className="row">
        <svg className={`flame ${s.current ? 'lit' : ''}`} viewBox="0 0 24 24" aria-hidden="true"><path d={FLAME} /></svg>
        <div className="grow">
          <h2 className="hero">{s.current} <span>{s.current === 1 ? 'week' : 'weeks'} in a row</span></h2>
          <p className="sub">Best: {s.best} {s.best === 1 ? 'week' : 'weeks'}</p>
        </div>
      </div>
      <div className="pips" role="img" aria-label={`${s.thisWeek} of ${s.goal} sessions this week`}>
        {Array.from({ length: s.goal }, (_, i) => <span key={i} className={i < s.thisWeek ? 'on' : ''} />)}
      </div>
      <div className="row between">
        <p className="grow">{message}</p>
        <button type="button" className="pill" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? 'Close' : `Goal: ${s.goal}`}</button>
      </div>
      {editing && (
        <>
          <Choices label="Weekly goal" hint="sessions" value={s.goal} options={[2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: String(n) }))}
            onChange={(n) => n && save(updateSettings({ weeklyGoal: n }))} />
          <p className="sub">A new goal applies to past weeks too, so your streak and its medal may change.</p>
        </>
      )}
    </section>
  )
}

export function MedalPanel({ medals, today }: { medals: Medal[]; today: string }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const open = medals.find((m) => m.id === openId)
  const earned = medals.reduce((n, m) => n + m.tiers.filter((t) => t.earned).length, 0)
  const total = medals.reduce((n, m) => n + m.tiers.length, 0)
  const shown = (m: Medal) => num(Math.floor(m.value * 10) / 10)
  return (
    <section className="panel">
      <div className="row between"><h2>Medals</h2><span className="count">{earned} of {total}</span></div>
      <div className="medals">
        {medals.map((m) => {
          const fresh = m.tiers.some((t) => t.earned && daysBetween(t.earned, today) < 7)
          return (
            <button key={m.id} type="button" aria-expanded={openId === m.id} onClick={() => setOpenId(openId === m.id ? null : m.id)}>
              {fresh && <span className="new">New</span>}
              <MedalIcon medal={m} />
              <b>{m.name}</b>
              <span className="sub">{m.tier ?? 'Not yet'}</span>
              <span className="meter" aria-hidden="true"><i style={{ width: `${m.next ? Math.min(100, (m.value / m.next.at) * 100) : 100}%` }} /></span>
              <span className="sub">{m.next ? `${shown(m)} / ${m.next.at}` : shown(m)}</span>
            </button>
          )
        })}
      </div>
      {open && (
        <div className="suggest" role="status">
          <strong>{open.name}: {shown(open)} {open.unit}</strong>
          <ul>
            {open.tiers.map((t) => (
              <li key={t.tier} className="row between">
                <span>{t.earned ? '✓ ' : ''}{t.tier}: {t.at}</span>
                <span>{t.earned ? `${shortDate(t.earned)} ${t.earned.slice(0, 4)}` : `${num(Math.ceil((t.at - open.value) * 10) / 10)} to go`}</span>
              </li>
            ))}
          </ul>
          {open.id === 'bests' && <p>Your heaviest load yet, for at least the bottom of the rep range. More reps or time also counts for bodyweight and holds.</p>}
        </div>
      )}
    </section>
  )
}
