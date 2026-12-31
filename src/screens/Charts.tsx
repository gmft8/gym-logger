import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { parseDate, shortDate } from '../dates'
import { num } from '../format'
import { ticks, type Point, type Week } from '../stats'

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(340)
  useEffect(() => {
    if (!ref.current) return
    const o = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)))
    o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  return [ref, width] as const
}

const H = 190, TOP = 12, BOTTOM = 24, LEFT = 36, RIGHT = 14

export function LineChart({ points, unit, label, describe }: {
  points: Point[]; unit: string; label: string; describe: (p: Point) => string
}) {
  const [ref, width] = useWidth()
  const [picked, setPicked] = useState<number | null>(null)
  const i = picked !== null && picked < points.length ? picked : points.length - 1
  const at = points[i]
  const times = points.map((p) => parseDate(p.date).getTime())
  const [t0, t1] = [times[0], times.at(-1)!]
  const values = points.map((p) => p.value)
  const ys = ticks(Math.min(...values), Math.max(...values))
  const [lo, hi] = [ys[0], ys.at(-1)!]
  const x = (t: number) => t0 === t1 ? (LEFT + width - RIGHT) / 2 : LEFT + ((t - t0) / (t1 - t0)) * (width - LEFT - RIGHT)
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOTTOM)
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    setPicked(times.reduce((best, t, j) => Math.abs(x(t) - px) < Math.abs(x(times[best]) - px) ? j : best, 0))
  }
  return (
    <div ref={ref}>
      <p className="readout" aria-live="polite"><strong>{num(at.value)} {unit}</strong> <span>{shortDate(at.date)}: {describe(at)}</span></p>
      <svg className="chart" width={width} height={H} role="img" tabIndex={0}
        aria-label={`${label}, ${points.length} sessions, latest ${num(points.at(-1)!.value)} ${unit}`}
        onPointerDown={pick} onPointerMove={pick}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setPicked(Math.max(0, i - 1))
          if (e.key === 'ArrowRight') setPicked(Math.min(points.length - 1, i + 1))
        }}>
        {ys.map((v) => (
          <g key={v}>
            <line className="grid" x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} />
            <text x={LEFT - 6} y={y(v) + 4} textAnchor="end">{num(v)}</text>
          </g>
        ))}
        <text x={x(t0)} y={H - 6} textAnchor={t0 === t1 ? 'middle' : 'start'}>{shortDate(points[0].date)}</text>
        {t0 !== t1 && <text x={x(t1)} y={H - 6} textAnchor="end">{shortDate(points.at(-1)!.date)}</text>}
        <line className="cross" x1={x(times[i])} x2={x(times[i])} y1={TOP} y2={H - BOTTOM} />
        <polyline className="line" points={points.map((p, j) => `${x(times[j])},${y(p.value)}`).join(' ')} />
        {points.length <= 30 && points.map((p, j) => <circle key={j} className="dot" cx={x(times[j])} cy={y(p.value)} r={4} />)}
        <circle className="dot picked" cx={x(times[i])} cy={y(at.value)} r={6} />
      </svg>
    </div>
  )
}

export function WeekBars({ weeks, planned }: { weeks: Week[]; planned: number }) {
  const [ref, width] = useWidth()
  const [picked, setPicked] = useState(weeks.length - 1)
  const h = 130, bottom = 22, top = 8, left = 22
  const max = Math.max(planned, ...weeks.map((w) => w.completed), 1)
  const slot = (width - left) / weeks.length
  const bar = Math.min(24, slot - 6)
  const y = (v: number) => top + (1 - v / max) * (h - top - bottom)
  const w = weeks[picked]
  return (
    <div ref={ref}>
      <p className="readout" aria-live="polite"><strong>{w.completed} {w.completed === 1 ? 'session' : 'sessions'}</strong>
        {' '}<span>week of {shortDate(w.monday)}: {w.sets} sets, {Math.round(w.cardioMin)} min cardio</span></p>
      <svg className="chart" width={width} height={h} role="group" aria-label="Sessions completed per week">
        {[0, Math.round(max / 2), max].map((v) => (
          <g key={v}>
            <line className="grid" x1={left} x2={width} y1={y(v)} y2={y(v)} />
            <text x={left - 6} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        {weeks.map((k, i) => {
          const x = left + i * slot + (slot - bar) / 2, top4 = y(k.completed), base = y(0)
          const r = Math.min(4, base - top4)
          return (
            <g key={k.monday} tabIndex={0} role="button" aria-label={`Week of ${shortDate(k.monday)}: ${k.completed} sessions`}
              onClick={() => setPicked(i)} onPointerEnter={() => setPicked(i)} onFocus={() => setPicked(i)}>
              <rect x={left + i * slot} y={0} width={slot} height={h} fill="transparent" />
              {k.completed > 0 && <path className={`bar ${i === picked ? 'picked' : ''}`}
                d={`M${x},${base}V${top4 + r}Q${x},${top4} ${x + r},${top4}H${x + bar - r}Q${x + bar},${top4} ${x + bar},${top4 + r}V${base}Z`} />}
            </g>
          )
        })}
        <text x={left} y={h - 5}>{shortDate(weeks[0].monday)}</text>
        <text x={width} y={h - 5} textAnchor="end">This week</text>
      </svg>
    </div>
  )
}
