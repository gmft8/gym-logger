import { measureOf, unitOf, type CardioValues, type Exercise, type Kind, type SetValues } from './model'

export const num = (n: number) => String(Math.round(n * 100) / 100).replace('-', '−')

export const loadLabel = (kind: Kind, loadKg: number | undefined) => {
  const l = loadKg ?? 0
  if (kind === 'bodyweight') return l === 0 ? 'Bodyweight' : l > 0 ? `Bodyweight + ${num(l)} kg` : `${num(-l)} kg assistance`
  if (kind === 'hold') return l === 0 ? 'No added load' : `${num(l)} kg`
  return loadKg === undefined ? 'No weight yet' : `${num(l)} kg`
}

// A non-breaking space before each dot keeps it from starting a line.
/** "60 kg × 8, 8, 7 reps · RIR 3, 3, 2": neighbouring sets at the same load are joined. */
export function describeSets(ex: Exercise, sets: SetValues[]): string {
  const m = measureOf(ex.kind)
  const groups: { load?: number; values: string[] }[] = []
  for (const s of sets) {
    const last = groups[groups.length - 1]
    const value = num(s[m] ?? 0)
    if (last && (last.load ?? 0) === (s.loadKg ?? 0)) last.values.push(value)
    else groups.push({ load: s.loadKg, values: [value] })
  }
  const unit = unitOf(ex.kind)
  const main = groups
    .map((g) => {
      const v = `${g.values.join(', ')} ${unit}`
      return ex.kind === 'mobility' || (ex.kind === 'hold' && !g.load) ? v : `${loadLabel(ex.kind, g.load)} × ${v}`
    })
    .join('\u00a0· ')
  const rirs = sets.map((s) => (s.rir === undefined ? '–' : s.rir >= 5 ? '5+' : String(s.rir)))
  const same = rirs.every((r) => r === rirs[0])
  const rir = same && rirs[0] === '–' ? '' : `\u00a0· RIR\u00a0${same ? rirs[0] : rirs.join(', ')}`
  return main + rir
}

export const describeCardio = (c: CardioValues) =>
  [
    `${num(c.durationSec / 60)} min`,
    c.distanceKm ? `${num(c.distanceKm)} km` : '',
    c.avgHr ? `${c.avgHr} bpm` : '',
    c.effort ? `effort ${c.effort}/10` : '',
  ].filter(Boolean).join('\u00a0· ')

export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
