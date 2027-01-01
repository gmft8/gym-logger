import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { cardioCsv, createBackup, parseBackup, restoreBackup, setsCsv, shareFile, type Backup } from '../backup'
import { db, updateSettings } from '../db'
import { localDate, longDate, shortDate } from '../dates'
import { count } from '../format'
import { programWeek, weekInRound } from '../liftPlan'
import { save } from '../stores'
import { NumberField } from '../ui'

export const backupAge = (at: number | undefined, now = Date.now()) => (at === undefined ? undefined : Math.floor((now - at) / 86_400_000))

export function DataScreen() {
  // Kept ready in advance: the share sheet must open directly from the tap.
  const backup = useLiveQuery(() => createBackup())
  const data = useLiveQuery(async () => ({
    sessions: await db.sessions.toArray(), exercises: await db.exercises.toArray(), sets: await db.sets.toArray(),
    cardio: await db.cardio.toArray(), settings: await db.settings.get('settings'),
  }))
  const [persisted, setPersisted] = useState<boolean>()
  const [incoming, setIncoming] = useState<Backup | null>(null)
  const [message, setMessage] = useState('')
  useEffect(() => { void navigator.storage?.persisted?.().then(setPersisted) }, [])
  if (!data || !backup) return null
  const { settings } = data
  const last = settings?.lastBackupAt
  const age = backupAge(last)
  const today = localDate()

  const exportBackup = async () => {
    const at = Date.now()
    const text = JSON.stringify({ ...backup, exportedAt: at })
    const { ok, value } = await save(shareFile(`gym-backup-${today}.json`, text, 'application/json'))
    if (ok && value) { await save(updateSettings({ lastBackupAt: at })); setMessage('Backup created. Check that the file is where you saved it.') }
    else if (ok) setMessage('Backup cancelled.')
  }

  return (
    <>
      <header className="top"><h1>Data</h1></header>
      {message && <p className="banner" role="status">{message}</p>}
      <section className="panel">
        <h2>Backup</h2>
        <p className="hero small">{last === undefined ? 'Never backed up' : age === 0 ? 'Backed up in the last day' : `Backed up ${age} ${age === 1 ? 'day' : 'days'} ago`}</p>
        {last !== undefined && <p className="sub">Last backup: {longDate(localDate(new Date(last)))} {new Date(last).getFullYear()}</p>}
        <p className="sub">Your log exists only on this device. Save a copy to Files or iCloud Drive every week.</p>
        <button type="button" className="btn primary big" onClick={exportBackup}>Back up now</button>
        <label className="btn file">Restore from a backup
          <input type="file" accept=".json,application/json" onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setMessage('')
            const r = await file.text().then(parseBackup).then((b) => ({ b }), (err: Error) => ({ err }))
            if ('b' in r) setIncoming(r.b)
            else setMessage(r.err.message)
          }} />
        </label>
        {incoming && (
          <div className="suggest reduce">
            <strong>Replace everything on this device?</strong>
            <p>The backup from {shortDate(localDate(new Date(incoming.exportedAt)))} has {count(incoming.data.sessions.length, 'session')} and {count(incoming.data.sets.length, 'set')}.
              This device has {count(data.sessions.length, 'session')} and {count(data.sets.length, 'set')}, which will be deleted.</p>
            <div className="row">
              <button type="button" className="btn danger armed" onClick={async () => {
                const { ok } = await save(restoreBackup(incoming))
                setIncoming(null)
                if (ok) setMessage('Backup restored.')
              }}>Replace</button>
              <button type="button" className="btn" onClick={() => setIncoming(null)}>Cancel</button>
            </div>
          </div>
        )}
      </section>
      <section className="panel">
        <h2>CSV export</h2>
        <p className="sub">For a spreadsheet. A CSV can't be restored, so it doesn't count as a backup.</p>
        <button type="button" className="btn" onClick={() => save(shareFile(`gym-sets-${today}.csv`, setsCsv(data.sessions, data.exercises, data.sets), 'text/csv'))}>Export sets</button>
        <button type="button" className="btn" onClick={() => save(shareFile(`gym-cardio-${today}.csv`, cardioCsv(data.sessions, data.cardio), 'text/csv'))}>Export cardio</button>
      </section>
      <section className="panel">
        <h2>Program</h2>
        <label className="field"><span className="field-label">Week 1 starts</span>
          <input className="text" type="date" value={settings?.programStart ?? ''} onChange={(e) => save(updateSettings({ programStart: e.target.value || undefined }))} /></label>
        <p className="sub">{settings?.programStart ? `You are in week ${weekInRound(programWeek(settings.programStart, today))} of the weights plan. After a long break, set this to today to start again with fewer sets.` : 'Set automatically by your first logged session.'}</p>
        <NumberField label="Bodyweight" unit="kg, optional" step={0.5} value={settings?.bodyweightKg} onChange={(v) => save(updateSettings({ bodyweightKg: v || undefined }))} />
        <p className="sub">Used only to size reductions for bodyweight exercises.</p>
      </section>
      <section className="panel">
        <h2>Storage</h2>
        <p className="sub">{persisted ? 'Protected: the system will not clear this data to free up space.' : 'Not marked as protected by the system yet. Regular backups matter even more.'} Deleting the app deletes the log.</p>
      </section>
    </>
  )
}
