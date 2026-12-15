import { useState } from 'react'
import type { GoalDirection, Pace, UnitSystem, WeightGoal } from '../types'
import type { TrendPoint } from '../lib/weight'
import {
  dailyEnergyDelta,
  healthyWeightRange,
  observedRate,
  paceRate,
  paceVerdict,
  PACES,
  recommendedGoal,
  resolveGoal,
  SUGGESTED_PACE,
} from '../lib/goals'
import { formatDate, formatWeight, fromDisplay, toDisplay, weightUnit } from '../lib/weight'
import { signed } from '../lib/format'

const DIRECTIONS: { id: GoalDirection; label: string }[] = [
  { id: 'lose', label: 'Lose' },
  { id: 'maintain', label: 'Maintain' },
  { id: 'gain', label: 'Gain' },
]

const PACE_LABELS: Record<Pace, string> = {
  mild: 'Mild',
  medium: 'Medium',
  aggressive: 'Aggressive',
}

/** How the trend is read back, in days. Long enough to outlast water weight. */
const OBSERVED_WINDOW = 28

function rateUnit(units: UnitSystem): string {
  return `${weightUnit(units)}/week`
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="profile-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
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
 * pinned and the third worked out. Only the speed produces a calorie figure,
 * so a destination on its own is reported as incomplete rather than quietly
 * given a pace.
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
    intended !== null && currentKg !== null
      ? paceVerdict(intended, currentKg, goal.direction)
      : null

  return (
    <section className="card">
      <div className="card-head">
        <h2>Weight goal</h2>
        <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}>
          Edit goal
        </button>
      </div>

      <p className="goal-statement">
        {goal.direction === 'maintain' ? (
          <>
            Hold{' '}
            <strong>{goal.targetKg !== null ? formatWeight(goal.targetKg, units) : '—'}</strong>
          </>
        ) : (
          <>
            {goal.direction === 'lose' ? 'Lose' : 'Gain'} to{' '}
            <strong>
              {goal.targetKg !== null ? formatWeight(goal.targetKg, units) : 'no target'}
            </strong>
            {goal.pace && <> at a {PACE_LABELS[goal.pace].toLowerCase()} pace</>}
            {intended !== null && intended !== 0 && (
              <>, {Math.abs(toDisplay(intended, units)).toFixed(2)} {rateUnit(units)}</>
            )}
          </>
        )}
      </p>

      {resolution.status === 'underdetermined' && (
        <p className="hint hint-error">
          A destination on its own cannot produce a plan. Pick a pace, or a date to arrive by, and
          the other one follows.
        </p>
      )}
      {resolution.status === 'unreachable' && (
        <p className="hint hint-error">
          That date has passed. Pick a later one, or choose a pace instead.
        </p>
      )}
      {resolution.status === 'achieved' && (
        <p className="hint">Target reached. Switch to maintaining to hold it, or set a new one.</p>
      )}

      <dl className="profile-facts">
        {resolution.remainingKg !== null && resolution.status !== 'achieved' && (
          <Fact label="To go">{formatWeight(Math.abs(resolution.remainingKg), units)}</Fact>
        )}
        {resolution.weeks !== null && resolution.weeks > 0 && (
          <Fact label="At this pace">
            {resolution.weeks < 1.5 ? 'About a week' : `About ${Math.round(resolution.weeks)} weeks`}
          </Fact>
        )}
        {resolution.etaIso && <Fact label="Arrives">{formatDate(resolution.etaIso)}</Fact>}
        {verdict && (
          <Fact label="Pace">
            <span className="goal-band">
              {verdict.band === 'beyond' ? 'Beyond aggressive' : PACE_LABELS[verdict.band]}
            </span>{' '}
            <span className="hint">{verdict.percentPerWeek.toFixed(2)}% of bodyweight a week</span>
          </Fact>
        )}
      </dl>

      {verdict && <p className="hint goal-note">{verdict.note}</p>}

      {intended !== null && intended !== 0 && (
        <div className="card-section">
          <h3>What this asks of a plan</h3>
          <p className="goal-statement">
            <strong>{signed(Math.round(dailyEnergyDelta(intended)), 0)} cal a day</strong> against
            maintenance.
          </p>
          <p className="hint">
            A starting estimate, from roughly 3,500 cal per pound of body mass. It over-predicts as
            a deficit runs on, so the figure worth trusting is the one your own readings imply.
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
          The pace is the part of a goal you can check every week. A target tells you nothing until
          you arrive.
        </p>
      </div>
    </section>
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

type PaceChoice = Pace | 'date'

function GoalForm({ goal, currentKg, heightCm, units, onSave, onCancel, onClear }: FormProps) {
  const suggestion = recommendedGoal(heightCm, currentKg)
  const band = heightCm ? healthyWeightRange(heightCm) : null

  const [direction, setDirection] = useState<GoalDirection>(
    goal?.direction ?? suggestion?.direction ?? 'lose',
  )
  const [target, setTarget] = useState(() => {
    const kg = goal?.targetKg ?? suggestion?.targetKg ?? null
    return kg === null ? '' : String(Number(toDisplay(kg, units).toFixed(1)))
  })
  const [choice, setChoice] = useState<PaceChoice>(goal?.byDate ? 'date' : (goal?.pace ?? SUGGESTED_PACE))
  const [byDate, setByDate] = useState(goal?.byDate ?? '')

  const submit = () => {
    const targetKg = target.trim() ? fromDisplay(Number(target), units) : null
    onSave({
      direction,
      targetKg: Number.isFinite(targetKg as number) ? targetKg : null,
      pace: direction === 'maintain' || choice === 'date' ? null : choice,
      byDate: direction === 'maintain' || choice !== 'date' ? null : byDate || null,
      toleranceKg: goal?.toleranceKg ?? fromDisplay(2, units),
      startKg: goal?.startKg ?? currentKg,
      startedAt: goal?.startedAt ?? new Date().toISOString(),
    })
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>{goal ? 'Edit weight goal' : 'Weight goal'}</h2>
      </div>

      {!goal && (
        <p className="card-sub">
          A goal is a destination and a speed. Both start from a suggestion; neither is binding.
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
          {suggestion && suggestion.direction === direction && (
            <span className="hint">Suggested from where your height puts a healthy BMI.</span>
          )}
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
          />
          {band && (
            <span className="hint">
              A healthy BMI at your height is {formatWeight(band[0], units)} to{' '}
              {formatWeight(band[1], units)}
              {suggestion && suggestion.direction !== 'maintain' && (
                <> — the suggestion is its near edge, the first target that reaches the range</>
              )}
              . BMI cannot tell muscle from fat, so the number is yours to set.
            </span>
          )}
        </label>

        {direction !== 'maintain' && (
          <div className="field">
            <span className="label">Pace</span>
            <div className="chips chips-wrap">
              {PACES.map((pace) => {
                const rate = currentKg ? paceRate(pace, direction, currentKg) : null
                return (
                  <button
                    key={pace}
                    type="button"
                    className="chip"
                    aria-pressed={choice === pace}
                    onClick={() => setChoice(pace)}
                  >
                    {PACE_LABELS[pace]}
                    {rate !== null && (
                      <span className="chip-aside">
                        {Math.abs(toDisplay(rate, units)).toFixed(2)} {rateUnit(units)}
                      </span>
                    )}
                    {pace === SUGGESTED_PACE && <span className="chip-aside">suggested</span>}
                  </button>
                )
              })}
              <button
                type="button"
                className="chip"
                aria-pressed={choice === 'date'}
                onClick={() => setChoice('date')}
              >
                By a date
              </button>
            </div>
            <span className="hint">
              Each pace is a share of bodyweight a week, so it eases as you approach the target
              rather than asking more of a lighter body.
            </span>
          </div>
        )}

        {direction !== 'maintain' && choice === 'date' && (
          <label className="field">
            <span className="label">Arrive by</span>
            <input type="date" value={byDate} onChange={(e) => setByDate(e.target.value)} />
            <span className="hint">The pace you need is worked out from this.</span>
          </label>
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
    </section>
  )
}
