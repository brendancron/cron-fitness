import { useState } from 'react'
import type { GoalDirection, MaintainGoal, Pace, PushGoal, UnitSystem, WeightGoal } from '../types'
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
import { bandFor, bmiFrom, BMI_BANDS } from '../lib/bmi'
import { sharePercent, signed } from '../lib/format'

const HEALTHY = BMI_BANDS.find((b) => b.id === 'healthy')!

/**
 * A weight read as a BMI and the band it falls in.
 *
 * The recommendation is made of this figure, so the card shows it rather than
 * only its consequence: "lose to 169 lb" is an instruction, while "28.2 now,
 * 25.0 there" is the reasoning, and the reasoning is the part a person can
 * disagree with.
 */
function readBmi(kg: number | null, heightCm: number | null) {
  if (kg === null || heightCm === null) return null
  const value = bmiFrom(kg, heightCm)
  return value === null ? null : { value, band: bandFor(value) }
}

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

/*
  The three kinds are described by what they are made of, not by what they
  sound like, because that is the thing that actually differs. Picking one is
  the first decision rather than a field inside a form that already assumed a
  shape.
*/
const KINDS: { id: GoalDirection; label: string; blurb: string }[] = [
  {
    id: 'lose',
    label: 'Lose weight',
    blurb: 'A destination and a pace. The pace is the part a plan is built from.',
  },
  {
    id: 'maintain',
    label: 'Maintain weight',
    blurb: 'A band to stay inside. No destination, no pace — only in or out.',
  },
  {
    id: 'gain',
    label: 'Gain weight',
    blurb: 'A destination and a pace, held slower so more of it arrives as muscle.',
  },
]

/** How the trend is read back, in days. Long enough to outlast water weight. */
const OBSERVED_WINDOW = 28

/** Default half-width of a maintain band: a round number in either unit. */
const defaultTolerance = (units: UnitSystem) => (units === 'imperial' ? fromDisplay(2, units) : 1)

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
 * Three kinds of goal, built differently because they are different: losing
 * and gaining are a destination plus a pace, and maintaining is a band. The
 * card picks the kind first, then asks only for what that kind is made of.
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
  // While creating: which kind is being set up, or null when still choosing.
  const [kind, setKind] = useState<GoalDirection | null>(null)

  const close = () => {
    setEditing(false)
    setKind(null)
  }

  if (!goal && kind === null) {
    return <KindChooser heightCm={heightCm} currentKg={currentKg} onPick={setKind} />
  }

  if (!goal || editing) {
    return (
      <GoalForm
        goal={goal}
        kind={goal?.direction ?? kind ?? 'lose'}
        onKindChange={setKind}
        currentKg={currentKg}
        heightCm={heightCm}
        units={units}
        maintenanceCalories={maintenanceCalories}
        onBack={goal ? undefined : () => setKind(null)}
        onCancel={goal ? close : undefined}
        onSave={(next) => {
          onSave(next)
          close()
        }}
        onClear={
          goal
            ? () => {
                onClear()
                close()
              }
            : undefined
        }
      />
    )
  }

  return (
    <GoalDisplay
      goal={goal}
      currentKg={currentKg}
      units={units}
      points={points}
      maintenanceCalories={maintenanceCalories}
      onEdit={() => setEditing(true)}
    />
  )
}

const VERBS: Record<GoalDirection, string> = {
  lose: 'losing',
  maintain: 'maintaining',
  gain: 'gaining',
}

function KindChooser({
  heightCm,
  currentKg,
  onPick,
}: {
  heightCm: number | null
  currentKg: number | null
  onPick: (kind: GoalDirection) => void
}) {
  const suggestion = recommendedGoal(heightCm, currentKg)
  const bmi = readBmi(currentKg, heightCm)
  return (
    <section className="card">
      <div className="card-head">
        <h2>Weight goal</h2>
      </div>
      <p className="card-sub">
        Pick what you are doing with your weight. Each kind asks for different things, because each
        is made of different parts.
      </p>
      <div className="pace-options" role="group" aria-label="Kind of goal">
        {KINDS.map((k) => (
          <button key={k.id} type="button" className="kind-option" onClick={() => onPick(k.id)}>
            <span className="pace-name">{k.label}</span>
            <span className="kind-blurb">{k.blurb}</span>
            {suggestion?.direction === k.id && <span className="kind-flag">suggested</span>}
          </button>
        ))}
      </div>
      {suggestion && bmi && (
        <p className="hint">
          {`Your BMI is ${bmi.value.toFixed(1)} — ${bmi.band.label.toLowerCase()} — which is why ${VERBS[suggestion.direction]} is suggested. BMI cannot tell muscle from fat, so take it as a starting point rather than a verdict.`}
        </p>
      )}
    </section>
  )
}

function GoalDisplay({
  goal,
  currentKg,
  units,
  points,
  maintenanceCalories,
  onEdit,
}: {
  goal: WeightGoal
  currentKg: number | null
  units: UnitSystem
  points: TrendPoint[]
  maintenanceCalories: number | null
  onEdit: () => void
}) {
  const resolution = resolveGoal(goal, currentKg)
  const intended = resolution.rateKgPerWeek
  const actual = observedRate(points, OBSERVED_WINDOW)
  const verdict =
    goal.direction !== 'maintain' && intended !== null && currentKg !== null
      ? paceVerdict(intended, currentKg, goal.direction)
      : null

  // How far past the edge of the band, signed: the distance that matters when
  // maintaining is to the nearest edge, not to the middle.
  const band = resolution.bandKg
  const outside =
    band === null || currentKg === null
      ? null
      : currentKg > band[1]
        ? currentKg - band[1]
        : currentKg < band[0]
          ? currentKg - band[0]
          : 0

  return (
    <section className="card">
      <div className="card-head">
        <h2>Weight goal</h2>
        <button type="button" className="btn btn-sm" onClick={onEdit}>
          Edit goal
        </button>
      </div>

      <p className="goal-statement">
        {goal.direction === 'maintain' ? (
          <>
            Hold <strong>{goal.holdKg !== null ? formatWeight(goal.holdKg, units) : '—'}</strong>
            {resolution.bandKg && (
              <>
                , give or take {formatWeight(goal.toleranceKg, units)}
              </>
            )}
          </>
        ) : (
          <>
            {goal.direction === 'lose' ? 'Lose' : 'Gain'} to{' '}
            <strong>
              {goal.targetKg !== null ? formatWeight(goal.targetKg, units) : 'no target'}
            </strong>{' '}
            at a {PACE_LABELS[goal.direction][goal.pace].toLowerCase()} pace
            {intended !== null && (
              <>, {Math.abs(toDisplay(intended, units)).toFixed(2)} {rateUnit(units)}</>
            )}
          </>
        )}
      </p>

      {resolution.status === 'underdetermined' && (
        <p className="hint hint-error">
          {goal.direction === 'maintain'
            ? 'Set a weight to hold, and log a weigh-in, to see whether you are inside the band.'
            : 'A pace is a share of your bodyweight, so a weigh-in is needed before it means anything. Log one and this fills in.'}
        </p>
      )}
      {resolution.status === 'achieved' && (
        <p className="hint">Target reached. Switch to maintaining to hold it, or set a new one.</p>
      )}
      {resolution.status === 'holding' && <p className="hint">Inside the band.</p>}
      {resolution.status === 'drifted' && outside !== null && (
        <p className="hint hint-error">
          {`${formatWeight(Math.abs(outside), units)} ${outside > 0 ? 'above' : 'below'} the band.`}
        </p>
      )}
      {goal.direction === 'maintain' && <p className="hint">{RECOMP_NOTE}</p>}

      <dl className="profile-facts">
        {resolution.bandKg && (
          <Fact label="Band">
            {formatWeight(resolution.bandKg[0], units)} to {formatWeight(resolution.bandKg[1], units)}
          </Fact>
        )}
        {currentKg !== null && goal.direction === 'maintain' && (
          <Fact label="Now">{formatWeight(currentKg, units)}</Fact>
        )}
        {goal.direction !== 'maintain' &&
          resolution.remainingKg !== null &&
          resolution.status !== 'achieved' && (
            <Fact label="To go">{formatWeight(Math.abs(resolution.remainingKg), units)}</Fact>
          )}
        {resolution.weeks !== null && resolution.weeks > 0 && (
          <Fact label="At this pace">
            {resolution.weeks < 1.5 ? 'About a week' : `About ${Math.round(resolution.weeks)} weeks`}
          </Fact>
        )}
        {resolution.etaIso && <Fact label="Arrives">{formatDate(resolution.etaIso)}</Fact>}
        {verdict && goal.direction !== 'maintain' && (
          <Fact label="Pace">
            <span className="goal-band">
              {verdict.band === 'beyond'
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
            {goal.direction === 'maintain' ? (
              'Steady'
            ) : intended === null ? (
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
          {intended !== null && actual !== null && (
            <Fact label="Difference">
              {`${signed(toDisplay(actual - intended, units), 2)} ${rateUnit(units)}`}
            </Fact>
          )}
        </dl>
        <p className="hint goal-note">
          {goal.direction === 'maintain'
            ? 'A band tells you where you are today. The drift tells you where you are heading, which is the part worth catching early.'
            : 'The pace is the part of a goal you can check every week. A target tells you nothing until you arrive.'}
        </p>
      </div>
    </section>
  )
}

interface FormProps {
  goal: WeightGoal | null
  kind: GoalDirection
  onKindChange: (kind: GoalDirection) => void
  currentKg: number | null
  heightCm: number | null
  units: UnitSystem
  maintenanceCalories: number | null
  onSave: (goal: WeightGoal) => void
  onBack?: () => void
  onCancel?: () => void
  onClear?: () => void
}

function GoalForm({
  goal,
  kind,
  onKindChange,
  currentKg,
  heightCm,
  units,
  maintenanceCalories,
  onSave,
  onBack,
  onCancel,
  onClear,
}: FormProps) {
  const suggestion = recommendedGoal(heightCm, currentKg)
  const band = heightCm ? healthyWeightRange(heightCm) : null

  const [direction, setDirection] = useState<GoalDirection>(kind)
  const asText = (kg: number | null) =>
    kg === null ? '' : String(Number(toDisplay(kg, units).toFixed(1)))

  const [target, setTarget] = useState(() => {
    if (goal) return asText(goal.direction === 'maintain' ? goal.holdKg : goal.targetKg)
    if (kind === 'maintain') return asText(currentKg)
    return asText(suggestion?.targetKg ?? null)
  })
  const [pace, setPace] = useState<Pace>(
    goal && goal.direction !== 'maintain' ? goal.pace : SUGGESTED_PACE,
  )
  const [tolerance, setTolerance] = useState(() =>
    asText(
      goal && goal.direction === 'maintain' ? goal.toleranceKg : defaultTolerance(units),
    ),
  )

  const pick = (next: GoalDirection) => {
    setDirection(next)
    onKindChange(next)
    // Maintaining holds where you are; the others aim somewhere else.
    if (next === 'maintain') setTarget(asText(currentKg))
    else if (direction === 'maintain') setTarget(asText(suggestion?.targetKg ?? null))
  }

  const parsed = target.trim() ? fromDisplay(Number(target), units) : null
  const valueKg = parsed !== null && Number.isFinite(parsed) ? parsed : null
  const nowBmi = readBmi(currentKg, heightCm)
  // Recomputed as the field is typed, so the band it lands in moves with it.
  const targetBmi = readBmi(valueKg, heightCm)
  const toleranceKg = tolerance.trim() ? fromDisplay(Number(tolerance), units) : null
  const options = paceOptions(direction, valueKg, currentKg)

  const submit = () => {
    const base = {
      startKg: goal?.startKg ?? currentKg,
      startedAt: goal?.startedAt ?? new Date().toISOString(),
    }
    onSave(
      direction === 'maintain'
        ? {
            ...base,
            direction: 'maintain',
            holdKg: valueKg,
            toleranceKg:
              toleranceKg !== null && Number.isFinite(toleranceKg) && toleranceKg > 0
                ? toleranceKg
                : defaultTolerance(units),
          }
        : { ...base, direction, targetKg: valueKg, pace },
    )
  }

  const kindCopy = KINDS.find((k) => k.id === direction)

  return (
    <section className="card">
      <div className="card-head">
        <h2>{goal ? 'Edit weight goal' : kindCopy?.label}</h2>
        {onBack && (
          <button type="button" className="btn btn-sm" onClick={onBack}>
            Change kind
          </button>
        )}
      </div>

      <p className="card-sub">{kindCopy?.blurb}</p>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {goal && (
          <div className="field">
            <span className="label">Kind</span>
            <div className="chips">
              {KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className="chip"
                  aria-pressed={direction === k.id}
                  onClick={() => pick(k.id)}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>
        )}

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
              {`A healthy BMI at your height is ${formatWeight(band[0], units)} to ${formatWeight(band[1], units)} — BMI ${HEALTHY.from} to ${HEALTHY.to}`}
              {direction !== 'maintain' && suggestion && suggestion.direction === direction && (
                <> — and the suggestion is its near edge, the first target that reaches the range</>
              )}
              . BMI cannot tell muscle from fat, so the number is yours to set.
            </span>
          )}
          {(nowBmi || targetBmi) && (
            <span className="hint goal-bmi">
              {nowBmi && (
                <span>
                  {`Now ${currentKg === null ? '' : formatWeight(currentKg, units)} · BMI ${nowBmi.value.toFixed(1)} · ${nowBmi.band.label.toLowerCase()}`}
                </span>
              )}
              {targetBmi && valueKg !== null && (
                <span>
                  {`${direction === 'maintain' ? 'Holding' : 'There'} ${formatWeight(valueKg, units)} · BMI ${targetBmi.value.toFixed(1)} · ${targetBmi.band.label.toLowerCase()}`}
                </span>
              )}
            </span>
          )}
        </label>

        {direction === 'maintain' ? (
          <>
            <label className="field">
              <span className="label">Give or take ({weightUnit(units)})</span>
              <input
                type="number"
                step="0.1"
                value={tolerance}
                onChange={(e) => setTolerance(e.target.value)}
              />
              <span className="hint">
                {valueKg !== null && toleranceKg !== null && toleranceKg > 0
                  ? `Anything from ${formatWeight(valueKg - toleranceKg, units)} to ${formatWeight(valueKg + toleranceKg, units)} counts as holding.`
                  : 'The half-width of the band that counts as holding.'}{' '}
                Weight swings a few pounds on water alone, so a band stops normal noise reading as
                failure.
              </span>
            </label>
            <p className="hint">{RECOMP_NOTE}</p>
          </>
        ) : (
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
                    <span className="pace-name">
                      {PACE_LABELS[direction][option.pace]}
                      <span className="pace-percent">{sharePercent(option.percentPerWeek)}</span>
                    </span>
                    <span className="pace-rate">
                      {`${Math.abs(toDisplay(option.rateKgPerWeek, units)).toFixed(2)} ${rateUnit(units)}`}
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
              A pace is the percentage: a share of bodyweight a week, fixed whatever you weigh. The
              rate and the calories are what it comes to at your weight today, and they ease as you
              approach the target rather than asking more of a lighter body.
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

export type { MaintainGoal, PushGoal }
