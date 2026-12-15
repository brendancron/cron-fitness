import { useMemo, useState } from 'react'
import { useProfile, useStore } from '../state/useStore'
import type { UnitSystem, WeightEntry } from '../types'
import {
  changeOver,
  formatDateTime,
  fromDateTimeLocal,
  fromDisplay,
  sortEntries,
  toDateTimeLocal,
  toDisplay,
  weightUnit,
  withTrend,
} from '../lib/weight'
import { WeightChart } from '../components/WeightChart'

const TREND_WINDOW = 7

const RANGES = [
  { id: '30', label: '30 days', days: 30 },
  { id: '90', label: '90 days', days: 90 },
  { id: '365', label: '1 year', days: 365 },
  { id: 'all', label: 'All', days: Infinity },
] as const

/** A signed change, with the direction named rather than colored. */
function ChangeTile({ label, change, units }: { label: string; change: number | null; units: UnitSystem }) {
  const unit = weightUnit(units)
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <span className="tile-value">
        {change === null ? (
          <span style={{ color: 'var(--text-secondary)' }}>&mdash;</span>
        ) : (
          <>
            {change > 0 ? '+' : change < 0 ? '−' : ''}
            {Math.abs(toDisplay(change, units)).toFixed(1)}
            <span className="unit">{unit}</span>
          </>
        )}
      </span>
      <span className="tile-delta">
        {change === null
          ? 'Not enough history yet'
          : change === 0
            ? 'No change'
            : `${change > 0 ? 'Up' : 'Down'} on the ${TREND_WINDOW}-day average`}
      </span>
    </div>
  )
}

export function WeightPage() {
  const { dispatch } = useStore()
  const profile = useProfile()
  const units = profile.units
  const unit = weightUnit(units)

  const [value, setValue] = useState('')
  const [useOverride, setUseOverride] = useState(false)
  const [when, setWhen] = useState(() => toDateTimeLocal(new Date().toISOString()))
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState<WeightEntry | null>(null)
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('90')

  const allPoints = useMemo(() => withTrend(profile.weights, TREND_WINDOW), [profile.weights])

  const visiblePoints = useMemo(() => {
    const days = RANGES.find((r) => r.id === range)!.days
    if (!Number.isFinite(days) || allPoints.length === 0) return allPoints
    const cutoff = allPoints[allPoints.length - 1].time - days * 86_400_000
    return allPoints.filter((p) => p.time >= cutoff)
  }, [allPoints, range])

  const latest = allPoints[allPoints.length - 1] ?? null
  const first = allPoints[0] ?? null

  function resetForm() {
    setValue('')
    setNote('')
    setUseOverride(false)
    setWhen(toDateTimeLocal(new Date().toISOString()))
    setEditing(null)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const entered = Number(value)
    if (!Number.isFinite(entered) || entered <= 0) return

    const kg = fromDisplay(entered, units)
    // No override means "now", recorded at submit time rather than page load.
    const at = useOverride ? fromDateTimeLocal(when) : new Date().toISOString()
    if (!at) return

    if (editing) {
      dispatch({ type: 'weight/update', entry: { ...editing, kg, at, note: note.trim() || undefined } })
    } else {
      dispatch({ type: 'weight/add', kg, at, note: note.trim() || undefined })
    }
    resetForm()
  }

  function startEdit(entry: WeightEntry) {
    setEditing(entry)
    setValue(toDisplay(entry.kg, units).toFixed(1))
    setWhen(toDateTimeLocal(entry.at))
    setUseOverride(true)
    setNote(entry.note ?? '')
  }

  function setUnits(next: UnitSystem) {
    // Keep whatever is half-typed meaningful by converting it too.
    const entered = Number(value)
    if (Number.isFinite(entered) && entered > 0) {
      setValue(toDisplay(fromDisplay(entered, units), next).toFixed(1))
    }
    dispatch({ type: 'units/set', units: next })
  }

  const rows = useMemo(() => sortEntries(profile.weights).reverse(), [profile.weights])

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Weight</h1>
          <p>
            Log a weigh-in and watch the trend. Day-to-day bodyweight is mostly water, so the {TREND_WINDOW}-day average
            is the line worth reading, not any single morning.
          </p>
        </div>
        <div className="inline">
          <button type="button" className="chip" aria-pressed={units === 'metric'} onClick={() => setUnits('metric')}>
            kg
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={units === 'imperial'}
            onClick={() => setUnits('imperial')}
          >
            lb
          </button>
        </div>
      </div>

      <div className="tiles">
        <div className="tile">
          <span className="tile-label">Latest</span>
          <span className="tile-value">
            {latest === null ? (
              <span style={{ color: 'var(--text-secondary)' }}>&mdash;</span>
            ) : (
              <>
                {toDisplay(latest.kg, units).toFixed(1)}
                <span className="unit">{unit}</span>
              </>
            )}
          </span>
          <span className="tile-delta">
            {latest === null ? 'Nothing logged yet' : formatDateTime(latest.entry.at)}
          </span>
        </div>
        <ChangeTile label="Last 7 days" change={changeOver(allPoints, 7)} units={units} />
        <ChangeTile label="Last 30 days" change={changeOver(allPoints, 30)} units={units} />
        <div className="tile">
          <span className="tile-label">Since the start</span>
          <span className="tile-value">
            {latest && first && latest !== first ? (
              <>
                {latest.kg - first.kg > 0 ? '+' : latest.kg - first.kg < 0 ? '−' : ''}
                {Math.abs(toDisplay(latest.kg - first.kg, units)).toFixed(1)}
                <span className="unit">{unit}</span>
              </>
            ) : (
              <span style={{ color: 'var(--text-secondary)' }}>&mdash;</span>
            )}
          </span>
          <span className="tile-delta">
            {first && latest && latest !== first
              ? `${profile.weights.length} readings since ${formatDateTime(first.entry.at).split(',')[0]}`
              : 'Log a second reading to compare'}
          </span>
        </div>
      </div>

      <div className="split">
        <section className="stack" style={{ gap: '1.25rem' }}>
          <div className="card">
            <div className="card-head">
              <h2>Over time</h2>
              <div className="chips">
                {RANGES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className="chip"
                    aria-pressed={range === option.id}
                    onClick={() => setRange(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {visiblePoints.length === 0 ? (
              <p className="empty">Nothing logged in this range yet. Add a weigh-in to start the chart.</p>
            ) : (
              <WeightChart points={visiblePoints} units={units} windowDays={TREND_WINDOW} />
            )}
          </div>

          <div>
            <div className="card-head">
              <h2>Every reading</h2>
              <span className="row-meta">{rows.length} logged</span>
            </div>
            <div className="table-wrap">
              <table>
                <caption className="sr-only">Every weigh-in, most recent first</caption>
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col" className="num">Weight</th>
                    <th scope="col">Note</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((entry) => (
                    <tr key={entry.id}>
                      <td>{formatDateTime(entry.at)}</td>
                      <td className="num">
                        {toDisplay(entry.kg, units).toFixed(1)} {unit}
                      </td>
                      <td className="row-meta">{entry.note ?? ''}</td>
                      <td>
                        <div className="row-actions">
                          <button type="button" className="btn btn-sm btn-ghost" onClick={() => startEdit(entry)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-danger"
                            aria-label={`Delete the reading from ${formatDateTime(entry.at)}`}
                            onClick={() => dispatch({ type: 'weight/remove', id: entry.id })}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={4} style={{ color: 'var(--text-secondary)' }}>
                        No readings yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>{editing ? 'Edit reading' : 'Log a weigh-in'}</h2>
            {editing && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>

          <form onSubmit={submit} className="stack" style={{ gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="weight-value">Weight</label>
              <input
                id="weight-value"
                type="number"
                min={0}
                step="0.1"
                inputMode="decimal"
                required
                placeholder={units === 'imperial' ? '180.0' : '82.5'}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <span className="hint">{unit}</span>
            </div>

            <div className="field">
              <label className="inline" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '0.875rem' }}>
                <input
                  type="checkbox"
                  checked={useOverride}
                  style={{ width: 'auto' }}
                  onChange={(e) => {
                    setUseOverride(e.target.checked)
                    if (e.target.checked) setWhen(toDateTimeLocal(new Date().toISOString()))
                  }}
                />
                Set the date and time myself
              </label>
              <span className="hint">
                {useOverride ? 'Backdating a reading you took earlier.' : 'Otherwise it is logged as now.'}
              </span>
            </div>

            {useOverride && (
              <div className="field">
                <label htmlFor="weight-when">Taken at</label>
                <input
                  id="weight-when"
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="weight-note">Note (optional)</label>
              <input
                id="weight-note"
                value={note}
                placeholder="After a rest day, traveling…"
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={!value.trim()}>
              {editing ? 'Save changes' : 'Log it'}
            </button>
          </form>

          <p className="card-sub" style={{ marginTop: '0.9rem', marginBottom: 0 }}>
            Readings are stored in kilograms and converted for display, so switching units never changes what you logged.
          </p>
        </section>
      </div>
    </>
  )
}
