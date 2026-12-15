import { useState } from 'react'
import type { GoalDirection, UnitSystem, WeightGoal } from '../types'
import type { TrendPoint } from '../lib/weight'
import {
  dailyEnergyDelta,
  healthyWeightRange,
  observedRate,
  rateVerdict,
  resolveGoal,
} from '../lib/goals'
import { formatDate, formatWeight, fromDisplay, toDisplay, weightUnit } from '../lib/weight'
import { signed } from '../lib/format'

const DIRECTIONS: { id: GoalDirection; label: string }[] = [
  { id: 'lose', label: 'Lose' },
  { id: 'maintain', label: 'Maintain' },
  { id: 'gain', label: 'Gain' },
]

/** How the trend is read back, in days. Long enough to outlast water weight. */
const OBSERVED_WINDOW = 28

function rateUnit(units: UnitSystem): string {
  return `${weightUnit(units)}/week`
}

/** A rate in the person's units, to one decimal. */
function formatRate(kgPerWeek: number, units: UnitSystem): string {
  return `${Math.abs(toDisplay(kgPerWeek, units)).toFixed(2)} ${rateUnit(units)}`
}

interface Props {
  goal: WeightGoal | null
  currentKg: number | null
  heightCm: number | null
  units: UnitSystem
  points: TrendPoint[]
  onSave: (goal: WeightGoal) => void
  onClear: () => void
}

/**
 * The goals layer for weight.
 *
 * A goal is a triangle — destination, speed, deadline — of which two are
 * pinned and the third is worked out. The card shows which corner is missing
 * rather than filling it in, because only the speed produces a calorie figure
 * and guessing one would be deciding the person's plan for them.
 */
export function WeightGoalCard({
  goal,
  currentKg,
  heightCm,
  units,
  points,
  onSave,
  onClear,
}: Props) {
  const [editing, setEditing] = useState(false)

  if (!goal || editing) {
    return (
      <GoalForm
        goal={goal}
        currentKg={currentKg}
        heightCm={heightCm}
        units={units}
        onCancel={goal ? () => setEditing(false) : undefined}
        onSave={(next) => {
          onSave(next)
          setEditing(false)
        }}
        onClear={
          goal
            ? () => {
                onClear()
                setEditing(false)
              }
            : undefined
        }
      />
    )
  }

  const resolution = resolveGoal(goal, currentKg)
  const intended = resolution.rateKgPerWeek
  const actual = observedRate(points, OBSERVED_WINDOW)
  const verdict =
    intended !== null && currentKg !== null ? rateVerdict(intended, currentKg, goal.direction) : null

  return (
    <div className="card">
      <div className="card-head">
        <h2>Weight goal</h2>
        <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}>
          Edit goal
        </button>
      </div>

      <p className="goal-statement">
        {goal.direction === 'maintain' ? (
          <>
            Hold <strong>{goal.targetKg !== null ? formatWeight(goal.targetKg, units) : '—'}</strong>
            {goal.toleranceKg > 0 && <> within {formatRate(goal.toleranceKg, units).split('/')[0]}</>}
          </>
        ) : (
          <>
            {goal.direction === 'lose' ? 'Lose' : 'Gain'} to{' '}
            <strong>{goal.targetKg !== null ? formatWeight(goal.targetKg, units) : 'no target'}</strong>
            {intended !== null && intended !== 0 && <> at {formatRate(intended, units)}</>}
          </>
        )}
      </p>

      {resolution.status === 'underdetermined' && (
        <p className="hint hint-error">
          A destination on its own cannot produce a plan. Add a rate, or a date to arrive by, and
          the other one follows.
        </p>
      )}
      {resolution.status === 'unreachable' && (
        <p className="hint hint-error">
          {goal.byDate
            ? 'That date has passed. Pick a later one, or set a rate instead.'
            : 'A rate of zero never arrives. Set a pace, or switch to maintaining.'}
        </p>
      )}
      {resolution.status === 'achieved' && (
        <p className="hint">
          Target reached. Switch to maintaining to hold it, or set a new one.
        </p>
      )}

      <dl className="profile-facts">
        {resolution.remainingKg !== null && resolution.status !== 'achieved' && (
          <Fact label="To go">{formatWeight(Math.abs(resolution.remainingKg), units)}</Fact>
        )}
        {resolution.weeks !== null && resolution.weeks > 0 && (
          <Fact label="At this pace">
            {resolution.weeks < 1.5
              ? 'About a week'
              : `About ${Math.round(resolution.weeks)} weeks`}
          </Fact>
        )}
        {resolution.etaIso && <Fact label="Arrives">{formatDate(resolution.etaIso)}</Fact>}
        {verdict && (
          <Fact label="Pace">
            <span className={`goal-band is-${verdict.band}`}>{verdict.band}</span>{' '}
            <span className="hint">{verdict.percentPerWeek.toFixed(2)}% of bodyweight a week</span>
          </Fact>
        )}
      </dl>

      {verdict && <p className="hint goal-note">{verdict.note}</p>}

      {/* The one thing the goal hands to a strategy. */}
      {intended !== null && intended !== 0 && (
        <div className="card-section">
          <h3>What this asks of a plan</h3>
          <p className="goal-statement">
            <strong>{signed(Math.round(dailyEnergyDelta(intended)), 0)} cal a day</strong> against
            maintenance.
          </p>
          <p className="hint">
            A starting estimate, from roughly 3,500 cal per pound of body mass. It over-predicts
            as a deficit runs on, so the figure worth trusting is the one your own readings imply.
          </p>
        </div>
      )}

      <div className="card-section">
        <h3>Intended against observed</h3>
        <dl className="profile-facts">
          <Fact label="Intended">
            {intended === null || intended === 0 ? (
              <span className="hint">No pace set</span>
            ) : (
              `${signed(toDisplay(intended, units), 2)} ${rateUnit(units)}`
            )}
          </Fact>
          <Fact label={`Observed (${OBSERVED_WINDOW} days)`}>
            {actual === null ? (
              <span className="hint">Not enough history yet</span>
            ) : (
              `${signed(toDisplay(actual, units), 2)} ${rateUnit(units)}`
            )}
          </Fact>
          {intended !== null && actual !== null && intended !== 0 && (
            <Fact label="Difference">
              {`${signed(toDisplay(actual - intended, units), 2)} ${rateUnit(units)}`}
            </Fact>
          )}
        </dl>
        <p className="hint goal-note">
          The rate is the part of a goal you can check every week. A target tells you nothing until
          you arrive.
        </p>
      </div>
    </div>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="profile-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

interface FormProps {
  goal: WeightGoal | null
  currentKg: number | null
  heightCm: number | null
  units: UnitSystem
  onSave: (goal: WeightGoal) => void
  onCancel?: () => void
  onClear?: () => void
}

function GoalForm({ goal, currentKg, heightCm, units, onSave, onCancel, onClear }: FormProps) {
  const [direction, setDirection] = useState<GoalDirection>(goal?.direction ?? 'lose')
  const [target, setTarget] = useState(
    goal?.targetKg !== null && goal?.targetKg !== undefined
      ? String(Number(toDisplay(goal.targetKg, units).toFixed(1)))
      : '',
  )
  const [rate, setRate] = useState(
    goal?.rateKgPerWeek !== null && goal?.rateKgPerWeek !== undefined
      ? String(Number(toDisplay(goal.rateKgPerWeek, units).toFixed(2)))
      : '',
  )
  const [byDate, setByDate] = useState(goal?.byDate ?? '')
  const [pin, setPin] = useState<'rate' | 'date'>(goal?.byDate ? 'date' : 'rate')

  const band = heightCm ? healthyWeightRange(heightCm) : null

  const submit = () => {
    const targetKg = target.trim() ? fromDisplay(Number(target), units) : null
    const rateKg = rate.trim() ? Math.abs(fromDisplay(Number(rate), units)) : null
    onSave({
      direction,
      targetKg: Number.isFinite(targetKg as number) ? targetKg : null,
      rateKgPerWeek: direction === 'maintain' || pin === 'date' ? null : rateKg,
      byDate: direction === 'maintain' || pin === 'rate' ? null : byDate || null,
      toleranceKg: goal?.toleranceKg ?? fromDisplay(2, units),
      startKg: goal?.startKg ?? currentKg,
      startedAt: goal?.startedAt ?? new Date().toISOString(),
    })
  }

  return (
    <div className="card">
      <div className="card-head">
        <h2>{goal ? 'Edit weight goal' : 'Weight goal'}</h2>
      </div>

      {!goal && (
        <p className="card-sub">
          A goal is a destination and a speed. Pin two of destination, speed and date, and the
          third follows.
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="field">
          <span className="label">Direction</span>
          <div className="chips">
            {DIRECTIONS.map((d) => (
              <button
                key={d.id}
                type="button"
                className="chip"
                aria-pressed={direction === d.id}
                onClick={() => setDirection(d.id)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span className="label">
            {direction === 'maintain' ? 'Weight to hold' : 'Target weight'} ({weightUnit(units)})
          </span>
          <input
            type="number"
            step="0.1"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={currentKg ? String(Number(toDisplay(currentKg, units).toFixed(1))) : ''}
          />
          {band && (
            <span className="hint">
              A healthy BMI at your height is {formatWeight(band[0], units)} to{' '}
              {formatWeight(band[1], units)}. A suggestion to start from, not a number to adopt —
              BMI cannot tell muscle from fat.
            </span>
          )}
        </label>

        {direction !== 'maintain' && (
          <>
            <div className="field">
              <span className="label">Pin</span>
              <div className="chips">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={pin === 'rate'}
                  onClick={() => setPin('rate')}
                >
                  A rate
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={pin === 'date'}
                  onClick={() => setPin('date')}
                >
                  A date
                </button>
              </div>
            </div>

            {pin === 'rate' ? (
              <label className="field">
                <span className="label">Rate ({rateUnit(units)})</span>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  placeholder={units === 'imperial' ? '1' : '0.5'}
                />
                <span className="hint">The date you arrive is worked out from this.</span>
              </label>
            ) : (
              <label className="field">
                <span className="label">Arrive by</span>
                <input
                  type="date"
                  value={byDate}
                  onChange={(e) => setByDate(e.target.value)}
                />
                <span className="hint">The rate you need is worked out from this.</span>
              </label>
            )}
          </>
        )}

        <div className="inline form-actions">
          <button type="submit" className="btn btn-primary">
            {goal ? 'Save goal' : 'Set goal'}
          </button>
          {onCancel && (
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
          )}
          {onClear && (
            <button type="button" className="btn btn-danger" onClick={onClear}>
              Remove goal
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
