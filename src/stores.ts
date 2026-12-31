import { useEffect, useState, useSyncExternalStore } from 'react'

function store<T>(initial: T) {
  let value = initial
  const subs = new Set<() => void>()
  return {
    get: () => value,
    set: (v: T) => { value = v; subs.forEach((f) => f()) },
    sub: (f: () => void) => { subs.add(f); return () => void subs.delete(f) },
  }
}
const useStore = <T,>(s: ReturnType<typeof store<T>>) => useSyncExternalStore(s.sub, s.get)

// --- Save errors: a failed write must never pass silently -------------------
const errorStore = store('')
export const useSaveError = () => useStore(errorStore)
export const clearSaveError = () => errorStore.set('')
export async function save<T>(work: Promise<T>): Promise<{ ok: boolean; value?: T }> {
  try {
    const value = await work
    return { ok: true, value }
  } catch (e) {
    console.error(e)
    errorStore.set(`Not saved: ${(e as Error).message || 'storage error'}. Try again.`)
    return { ok: false }
  }
}

// --- Rest timer: stores the end time, so it survives lock, reload and backgrounding
export interface Rest { endsAt: number; label: string }
const KEY = 'rest-timer'
const readRest = (): Rest | null => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Rest | null
    return r && Date.now() - r.endsAt < 10 * 60_000 ? r : null
  } catch { return null }
}
const restStore = store<Rest | null>(readRest())
export const useRest = () => useStore(restStore)
export const setRest = (r: Rest | null) => {
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r))
    else localStorage.removeItem(KEY)
  } catch { /* the timer still runs in memory */ }
  restStore.set(r)
}

let audio: AudioContext | undefined
/** iOS only allows sound that was unlocked by a tap, so call this from a tap handler. */
export function unlockAudio() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch { /* no sound available */ }
}
export function beep() {
  if (!audio || audio.state !== 'running') return
  for (let i = 0; i < 3; i++) {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    const t = audio.currentTime + i * 0.25
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.4, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t + 0.2)
  }
}
export function startRest(seconds: number, label: string) {
  if (seconds > 0) setRest({ endsAt: Date.now() + seconds * 1000, label })
}

/** Current time, refreshed while `active` and whenever the app comes back to the front. */
export function useNow(active: boolean, everyMs = 250) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    document.addEventListener('visibilitychange', tick)
    const id = active ? setInterval(tick, everyMs) : undefined
    return () => { document.removeEventListener('visibilitychange', tick); clearInterval(id) }
  }, [active, everyMs])
  return now
}
