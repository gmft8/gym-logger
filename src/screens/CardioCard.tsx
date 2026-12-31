import { useRef, useState } from 'react'
import { db, logCardio, type SessionRef } from '../db'
import { describeCardio } from '../format'
import type { CardioEntry, CardioValues, Intensity } from '../model'
import { save } from '../stores'
import { Choices, ConfirmButton, NumberField } from '../ui'
import { shortDate } from '../dates'

const TYPES = ['Run', 'Bike', 'Row', 'Walk', 'Elliptical', 'Swim', 'Ski erg', 'Other']
export const INTENSITY: Record<Intensity, string> = { intense: 'Intense cardio', zone2: 'Zone 2 cardio' }

function CardioForm({ value, onChange }: { value: CardioValues; onChange: (v: CardioValues) => void }) {
  const set = (patch: Partial<CardioValues>) => onChange({ ...value, ...patch })
  const effort = Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))
  return (
    <div className="setform">
      <Choices label="Type" options={TYPES.map((t) => ({ value: t, label: t }))} value={value.type}
        onChange={(type) => type && set({ type })} />
      <NumberField label="Duration" unit="min" step={1} value={value.durationSec ? value.durationSec / 60 : undefined}
        onChange={(v) => set({ durationSec: Math.round((v ?? 0) * 60) })} />
      <NumberField label="Distance" unit="km" step={0.5} value={value.distanceKm} onChange={(distanceKm) => set({ distanceKm })} />
      <NumberField label="Average heart rate" unit="bpm" integer step={1} max={250} value={value.avgHr} onChange={(avgHr) => set({ avgHr })} />
      <Choices label="Effort" hint="1 easy, 10 all-out" options={effort} value={value.effort} clearable onChange={(e) => set({ effort: e })} />
      <input className="text" aria-label="Cardio note" placeholder="Note" value={value.notes ?? ''}
        onChange={(e) => set({ notes: e.target.value || undefined })} />
    </div>
  )
}

export function CardioCard(p: {
  intensity: Intensity; sessionRef: SessionRef; entries: CardioEntry[]; previous?: { date: string; entry: CardioEntry }
  open: boolean; onToggle: () => void
}) {
  const blank: CardioValues = { type: p.previous?.entry.type ?? 'Run', intensity: p.intensity, durationSec: 0 }
  const [draft, setDraft] = useState<CardioValues | null>(null)
  const [editing, setEditing] = useState<CardioEntry | null>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const value = draft ?? blank
  const done = p.entries.length > 0

  return (
    <section id={`card-${p.intensity}`} className={`card ${p.open ? 'open' : ''}`}>
      <button type="button" className="card-head" aria-expanded={p.open} onClick={p.onToggle}>
        <span className="grow">
          <span className="card-title">{INTENSITY[p.intensity]}</span>
          <span className="sub">{p.previous
            ? `Last ${shortDate(p.previous.date)}: ${p.previous.entry.type}, ${describeCardio(p.previous.entry)}` : 'No previous result'}</span>
        </span>
        <span className={`count ${done ? 'done' : ''}`}>{done ? '✓ 1/1' : '0/1'}</span>
      </button>
      {p.open && (
        <div className="card-body">
          {p.entries.length > 0 && (
            <ol className="sets">
              {p.entries.map((c) => editing?.id === c.id ? (
                <li key={c.id} className="editing">
                  <CardioForm value={editing} onChange={(v) => setEditing({ ...editing, ...v })} />
                  <div className="row">
                    <button type="button" className="btn primary" disabled={!editing.durationSec}
                      onClick={async () => { if ((await save(db.cardio.put(editing))).ok) setEditing(null) }}>Save changes</button>
                    <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                  <ConfirmButton label="Delete cardio" confirm="Tap again to delete" onConfirm={async () => {
                    if ((await save(db.cardio.delete(c.id))).ok) setEditing(null)
                  }} />
                </li>
              ) : (
                <li key={c.id}>
                  <button type="button" onClick={() => setEditing(c)} aria-label={`Edit ${c.type}`}>
                    <span className="setno">{c.type}</span>
                    <span className="grow">{describeCardio(c)}{c.notes && <small>{c.notes}</small>}</span>
                    <span className="edit">Edit</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {!editing && (
            <>
              <CardioForm key={p.entries.length} value={value} onChange={setDraft} />
              <button type="button" className="btn primary big stick" disabled={!value.durationSec || busy} onClick={async () => {
                if (lock.current) return
                lock.current = true
                setBusy(true)
                if ((await save(logCardio(p.sessionRef, value))).ok) setDraft(null)
                setTimeout(() => { lock.current = false; setBusy(false) }, 500)
              }}>{value.durationSec ? 'Log cardio' : 'Enter the duration'}</button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
