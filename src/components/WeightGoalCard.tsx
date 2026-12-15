import { useState } from 'react'
import type { GoalDirection, Pace, UnitSystem, WeightGoal } from '../types'
import type { TrendPoint } from '../lib/weight'
import {
  dailyEnergyDelta,
  healthyWeightRange,
  observedRate,
  paceOptions,
  PACE_LABELS,
  paceVerdict,
  recommendedGoal,
  resolveGoal,
  SUGGESTED_PACE,
} from '../lib/goals'
import { formatDate, formatWeight, fromDisplay, toDisplay, weightUnit } from '../lib/weight'
import { signed } from '../lib/format'

/*
  Holding weight is not the same as nothing happening, and the card should not
  imply that it is. Recomposition — losing fat and adding muscle at a steady
  scale weight — is a real intent that this metric is blind to by construction:
  the scale reports one number, and two changes that cancel inside it look like
  no change at all. Saying so is the honest version until a measure of
  composition exists to carry that goal instead.
*/
const RECOMP_NOTE =
  'Holding your weight does not mean nothing is changing underneath it. Training hard with enough protein can trade fat for muscle at a steady weight — the scale cannot see that happen, because it reports one number and the two changes cancel inside it. Tracking it would take a measure of composition, which this app does not have yet.'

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
  /**
   * Daily calories to hold steady, or null when the body details behind that
   * estimate are missing. Null means the card shows the budget against
   * maintenance without claiming to know what maintenance is.
   */
  maintenanceCalories: number | null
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
  maintenanceCalories,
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
        maintenanceCalories={maintenanceCalories}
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
            {goal.pace && <> at a {PACE_LABELS[goal.direction][goal.pace].toLowerCase()} pace</>}
            {intended !== null && intended !== 0 && (
              <>, {Math.abs(toDisplay(intended, units)).toFixed(2)} {rateUnit(units)}</>
            )}
          </>
        )}
      </p>

      {resolution.status === 'underdetermined' && (
        <p className="hint hint-error">
          {currentKg === null
            ? 'A pace is a share of your bodyweight, so a weigh-in is needed before it means anything. Log one and this fills in.'
            : 'No pace set, so there is nothing to hand a plan. Pick one and the rest follows.'}
        </p>
      )}
      {resolution.status === 'achieved' && (
        <p className="hint">Target reached. Switch to maintaining to hold it, or set a new one.</p>
      )}
      {goal.direction === 'maintain' && <p className="hint">{RECOMP_NOTE}</p>}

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
              {verdict.band === 'beyond' || goal.direction === 'maintain'
                ? 'Beyond the usual'
                : PACE_LABELS[goal.direction][verdict.band]}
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
            {maintenanceCalories === null ? (
              <>
                <strong>{signed(Math.round(dailyEnergyDelta(intended)), 0)} cal a day</strong>{' '}
                against maintenance.
              </>
            ) : (
              <>
                <strong>
                  {Math.round(maintenanceCalories + dailyEnergyDelta(intended)).toLocaleString()} cal
                  a day
                </strong>{' '}
                — {signed(Math.round(dailyEnergyDelta(intended)), 0)} against a maintenance of{' '}
                {Math.round(maintenanceCalories).toLocaleString()}.
              </>
            )}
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
  maintenanceCalories: number | null
  onSave: (goal: WeightGoal) => void
  onCancel?: () => void
  onClear?: () => void
}

function GoalForm({
  goal,
  currentKg,
  heightCm,
  units,
  maintenanceCalories,
  onSave,
  onCancel,
  onClear,
}: FormProps) {
  const suggestion = recommendedGoal(heightCm, currentKg)
  const band = heightCm ? healthyWeightRange(heightCm) : null

  const [direction, setDirection] = useState<GoalDirection>(
    goal?.direction ?? suggestion?.direction ?? 'lose',
  )
  const [target, setTarget] = useState(() => {
    const kg = goal?.targetKg ?? suggestion?.targetKg ?? null
    return kg === null ? '' : String(Number(toDisplay(kg, units).toFixed(1)))
  })
  const [pace, setPace] = useState<Pace>(goal?.pace ?? SUGGESTED_PACE)

  // Recomputed as the target is typed, so the dates move with it.
  const targetKg = target.trim() ? fromDisplay(Number(target), units) : null
  const options = paceOptions(direction, Number.isFinite(targetKg as number) ? targetKg : null, currentKg)

  const submit = () => {
    onSave({
      direction,
      targetKg: Number.isFinite(targetKg as number) ? targetKg : null,
      pace: direction === 'maintain' ? null : pace,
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

        {direction === 'maintain' && <p className="hint">{RECOMP_NOTE}</p>}

        {direction !== 'maintain' && (
          <div className="field">
            <span className="label">Pace</span>
            <div className="pace-options" role="group" aria-label="Pace">
              {options.map((option) => {
                const budget = Math.round(dailyEnergyDelta(option.rateKgPerWeek))
                return (
                  <button
                    key={option.pace}
                    type="button"
                    className="pace-option"
                    aria-pressed={pace === option.pace}
                    onClick={() => setPace(option.pace)}
                  >
                    <span className="pace-name">{PACE_LABELS[direction][option.pace]}</span>
                    <span className="pace-rate">
                      {Math.abs(toDisplay(option.rateKgPerWeek, units)).toFixed(2)}{' '}
                      {rateUnit(units)}
                    </span>
                    <span className="pace-cals">
                      {maintenanceCalories !== null && (
                        <strong>
                          {Math.round(maintenanceCalories + budget).toLocaleString()} cal
                        </strong>
                      )}
                      <span className="pace-budget">{signed(budget, 0)}</span>
                    </span>
                    <span className="pace-eta">
                      {option.etaIso ? `done ${formatDate(option.etaIso)}` : 'no end date'}
                    </span>
                  </button>
                )
              })}
            </div>
            <span className="hint">
              Each pace is a share of bodyweight a week, so it eases as you approach the target
              rather than asking more of a lighter body.
              {maintenanceCalories === null &&
                ' Fill in your date of birth, height and a weigh-in to see what each one costs a day.'}
            </span>
          </div>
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
