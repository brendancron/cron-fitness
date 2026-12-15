import { useProfile, useStore } from '../state/useStore'
import { atLeast, atMost, between, NO_GOAL, type Goals, type MacroGoal, type MacroKey, type WeightGoal } from '../types'
import {
  goalKind,
  MACRO_KEYS,
  MACRO_LABELS,
  MACRO_UNITS,
  representativeGrams,
  type GoalKind,
} from '../lib/macros'
import { formatWeight, latestEntry, perWeightUnit, toDisplay, weightUnit, withTrend } from '../lib/weight'
import { ageFrom } from '../lib/profiles'
import { Dot } from '../components/viz'
import { WeightGoalCard } from '../components/WeightGoalCard'
import { macrosFromGoal, proteinFloor, rateFromCalories, resolveGoal } from '../lib/goals'
import { totalExpenditure, type TdeeInput } from '../lib/tdee'

/** Stand-ins when a profile has not filled its body details in yet. */
const DEFAULT_AGE = 30
const DEFAULT_WEIGHT_KG = 80
const DEFAULT_HEIGHT_CM = 180

const KIND_ORDER: GoalKind[] = ['max', 'min', 'range', 'none']

/** Keeps whatever numbers were already typed when the kind changes. */
function changeKind(goal: MacroGoal, kind: GoalKind, fallback: number): MacroGoal {
  const anchor = goal.min ?? goal.max ?? fallback
  switch (kind) {
    case 'min':
      return atLeast(goal.min ?? anchor)
    case 'max':
      return atMost(goal.max ?? anchor)
    case 'range':
      return between(goal.min ?? Math.round(anchor * 0.9), goal.max ?? Math.round(anchor * 1.1))
    default:
      return NO_GOAL
  }
}

const FALLBACK: Record<MacroKey, number> = { calories: 2400, protein: 180, carbs: 250, fat: 80 }

function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/*
  What the operator control reads, closed. A symbol where one says it exactly
  and a word where it does not — a lone dash for "no target" would be a riddle,
  and a clipped "At most" was worse.
*/
const BOUND_LABELS: Record<GoalKind, string> = {
  max: '\u2264',
  min: '\u2265',
  range: 'between',
  none: 'no target',
}

/**
 * One macro, read and edited in the same place. The operator sits in front of
 * the figure so the tile reads as the bound it is — "\u2264 1,879 cal" — rather
 * than as a number with its meaning parked in a separate column.
 */
function MacroBoundTile({
  macro,
  goal,
  note,
  onChange,
}: {
  macro: MacroKey
  goal: MacroGoal
  note?: string | null
  onChange: (g: MacroGoal) => void
}) {
  const kind = goalKind(goal)
  const unit = MACRO_UNITS[macro]
  const step = macro === 'calories' ? 10 : 5
  const label = MACRO_LABELS[macro]

  const numberInput = (which: 'min' | 'max', ariaLabel: string) => (
    <>
      <label className="sr-only" htmlFor={`bound-${which}-${macro}`}>
        {ariaLabel}
      </label>
      <input
        id={`bound-${which}-${macro}`}
        className="bound-value"
        type="number"
        min={0}
        step={step}
        value={goal[which] ?? 0}
        onChange={(e) => onChange({ ...goal, [which]: Math.max(0, Number(e.target.value) || 0) })}
      />
    </>
  )

  return (
    <div className="tile tile-bound">
      <span className="tile-label">
        <Dot macro={macro} />
        {label}
      </span>

      <div className="bound-edit">
        <label className="sr-only" htmlFor={`kind-${macro}`}>
          Target type for {label}
        </label>
        <select
          id={`kind-${macro}`}
          className="bound-kind"
          value={kind}
          onChange={(e) => onChange(changeKind(goal, e.target.value as GoalKind, FALLBACK[macro]))}
        >
          {KIND_ORDER.map((option) => (
            <option key={option} value={option}>
              {BOUND_LABELS[option]}
            </option>
          ))}
        </select>

        {kind === 'none' ? null : kind === 'range' ? (
          <>
            {numberInput('min', `Minimum ${label} in ${unit}`)}
            <span className="bound-sep">&ndash;</span>
            {numberInput('max', `Maximum ${label} in ${unit}`)}
            <span className="unit">{unit}</span>
          </>
        ) : (
          <>
            {numberInput(kind === 'min' ? 'min' : 'max', `${kind === 'min' ? 'Minimum' : 'Maximum'} ${label} in ${unit}`)}
            <span className="unit">{unit}</span>
          </>
        )}
      </div>

      {note && <span className="tile-note">{note}</span>}
    </div>
  )
}

export function GoalsPage() {
  const { dispatch } = useStore()
  const profile = useProfile()
  const goals = profile.goals

  const setGoals = (next: Goals) => dispatch({ type: 'goals/set', goals: next })
  const setGoal = (macro: MacroKey, goal: MacroGoal) => setGoals({ ...goals, [macro]: goal })

  /*
    Every figure behind maintenance now comes from the profile and the weight
    log. The page used to carry its own copy of these as what-ifs, which meant
    the activity level a goal's calories rested on was page-local and reset to
    "moderate" on every reload — a goal quietly built on a different body than
    the one the profile describes.
  */
  const loggedWeight = latestEntry(profile.weights)
  const age = ageFrom(profile.body.dob)
  const tdee: TdeeInput = {
    sex: profile.body.sex,
    age: age ?? DEFAULT_AGE,
    weight: loggedWeight?.kg ?? DEFAULT_WEIGHT_KG,
    height: profile.body.heightCm ?? DEFAULT_HEIGHT_CM,
    activity: profile.body.activity,
  }

  /*
    Maintenance is only passed on when every figure behind it is real. The
    estimate above falls back to a default age, height and weight so the page
    always has something to show, but a calorie target built on a guessed age
    would be a invented number wearing a precise face.
  */
  const bodyKnown = age !== null && profile.body.heightCm !== null && loggedWeight !== null
  const maintenance = bodyKnown ? totalExpenditure(tdee) : null

  /*
    Saving a goal regenerates the bounds from it, here rather than in the
    reducer, because the calorie figure needs the maintenance estimate and that
    is assembled on this page from details the goal knows nothing about.
  */
  const buildMacros = (goal: WeightGoal) =>
    macrosFromGoal(goal, loggedWeight?.kg ?? null, maintenance)

  /*
    What the calorie bound comes to on the scale. The goal turns a pace into
    calories; this turns the calories back, so a figure typed by hand is read
    in the units the goal was expressed in and the two can be compared.
  */
  const plannedCalories = representativeGrams(goals.calories)
  const plannedRate =
    plannedCalories !== null && maintenance !== null ? rateFromCalories(plannedCalories, maintenance) : null

  const describePace = (rateKgPerWeek: number) => {
    const perWeek = Math.abs(toDisplay(rateKgPerWeek, profile.units))
    // Under a rounding's worth a week is not a direction, it is noise.
    if (perWeek < 0.05) return 'hold your weight'
    return `${rateKgPerWeek < 0 ? 'lose' : 'gain'} about ${perWeek.toFixed(2)} ${weightUnit(profile.units)} a week`
  }
  const paceSentence = plannedRate === null ? '' : describePace(plannedRate)

  const intendedRate = profile.weightGoal
    ? resolveGoal(profile.weightGoal, loggedWeight?.kg ?? null).rateKgPerWeek
    : null
  const intendedNote =
    plannedRate === null || intendedRate === null
      ? null
      : Math.abs(plannedRate - intendedRate) < 0.01
        ? 'That is the pace your goal asks for.'
        : `Your goal asks to ${describePace(intendedRate)}.`

  /*
    Where each generated figure came from, said on the tile itself. A bound with
    no account of itself reads as arbitrary — which is the whole objection to
    the hand-typed ones this layer replaced.

    Rebuilding the goal's macros is how the note knows what the tile is supposed
    to hold, so an edited figure can state what it departed from rather than
    quietly dropping the explanation along with the number.
  */
  const generated = profile.weightGoal ? buildMacros(profile.weightGoal) : null
  const floor = profile.weightGoal ? proteinFloor(profile.weightGoal, loggedWeight?.kg ?? null) : null

  const sources: Partial<Record<MacroKey, string>> = {}
  if (floor !== null) {
    const anchor = formatWeight(floor.anchorKg, profile.units)
    // Stated per the reader's own unit of weight: a g/kg figure is no use to
    // someone whose every other number on this page is in pounds.
    const density = Number(perWeightUnit(floor.gPerKg, profile.units).toFixed(2))
    const per = `${density} g per ${weightUnit(profile.units)}`
    sources.protein =
      floor.anchor === 'target'
        ? `${per} of your ${anchor} target`
        : `${per} of your current ${anchor}`
  }
  if (generated !== null && generated.calories.max !== null && maintenance !== null) {
    const delta = generated.calories.max - maintenance
    const signed = `${delta > 0 ? '+' : ''}${Math.round(delta).toLocaleString()}`
    sources.calories = `${signed} a day on a maintenance of ${Math.round(maintenance).toLocaleString()}`
  }

  const noteFor = (macro: MacroKey): string | null => {
    const source = sources[macro]
    if (source === undefined) return null
    const asks = generated === null ? null : representativeGrams(generated[macro])
    const held = representativeGrams(goals[macro])
    // Edited away from the generated figure: name both, so the tile still says
    // where its number should have come from.
    if (asks !== null && held !== null && asks !== held) {
      return `Your goal asks ${asks.toLocaleString()} — ${source}`
    }
    return sentenceCase(source)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Macro goals</h1>
          <p>
            Set bounds rather than exact figures — a ceiling on what you want to stay under, a floor on what you want to
            clear, or no target at all. Everything else in the app is measured against these.
          </p>
        </div>
      </div>

      {/*
        The order is the point. A weight goal is upstream of the macros: it is
        what the macros are for. Showing both at once invited them to be set
        independently, which is how the page ended up with a hand-typed calorie
        ceiling sitting under a goal that implies a different one.
      */}
      <WeightGoalCard
        goal={profile.weightGoal}
        currentKg={loggedWeight?.kg ?? null}
        heightCm={profile.body.heightCm}
        units={profile.units}
        points={withTrend(profile.weights)}
        maintenanceCalories={maintenance}
        onSave={(goal) => dispatch({ type: 'weightGoal/set', goal, goals: buildMacros(goal) })}
        onClear={() => dispatch({ type: 'weightGoal/clear' })}
      />

      {profile.weightGoal === null ? (
        <p className="hint">
          Your macros come next, and they come from this. Set a weight goal above and the calories
          it asks for carry down into the breakdown.
        </p>
      ) : (
        <>
          <div className="page-head">
            <div>
              <h2>Your macro breakdown</h2>
              <p>
                Generated from the weight goal above when you set it — the calories its pace
                asks for, and the protein that pace is worth defending. Adjust anything here
                afterwards; it is yours once it is written.
              </p>
            </div>
          </div>

          <div className="tiles">
            {MACRO_KEYS.map((macro) => (
              <MacroBoundTile
                key={macro}
                macro={macro}
                goal={goals[macro]}
                note={noteFor(macro)}
                onChange={(g) => setGoal(macro, g)}
              />
            ))}
          </div>

          {/*
            The calorie figure answers for itself. Run the goal's own conversion
            backwards and a hand-typed ceiling states the pace it implies, so
            tinkering is checked against the scale rather than against a rule
            about what you were supposed to have typed.
          */}
          <p className="card-sub" style={{ marginTop: '0.75rem' }}>
            {plannedRate === null
              ? 'Set a calorie bound, and with your details filled in this will say what it comes to on the scale.'
              : `At ${plannedCalories!.toLocaleString()} cal a day you would ${paceSentence}.`}
            {intendedNote && <> {intendedNote}</>}
          </p>

          <div className="inline form-actions" style={{ marginTop: '0.75rem' }}>
            {profile.weightGoal !== null && (
              <button type="button" className="btn btn-sm" onClick={() => setGoals(buildMacros(profile.weightGoal!))}>
                Rebuild from my weight goal
              </button>
            )}
            <span className="hint">
              A macro set to <strong>no target</strong> is still counted and shown everywhere — it just is not judged.
            </span>
          </div>

        </>
      )}
    </>
  )
}
