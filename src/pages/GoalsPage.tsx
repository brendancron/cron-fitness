import { useState } from 'react'
import { useProfile, useStore } from '../state/useStore'
import { atLeast, atMost, between, NO_GOAL, type Body, type Goals, type MacroGoal, type MacroKey, type Sex } from '../types'
import {
  caloriesFromMacros,
  describeGoal,
  energySplit,
  goalKind,
  MACRO_KEYS,
  MACRO_LABELS,
  MACRO_UNITS,
  representativeGrams,
  type GoalKind,
} from '../lib/macros'
import { anchorFrom, applyNumbers, GOAL_TEMPLATES, matchingTemplate } from '../lib/goalTemplates'
import {
  formatHeight,
  formatWeight,
  fromFeetInches,
  latestEntry,
  toFeetInches,
  withTrend,
} from '../lib/weight'
import { ageFrom } from '../lib/profiles'
import { EnergySplitBar, MacroTile } from '../components/viz'
import { WeightGoalCard } from '../components/WeightGoalCard'
import { dailyEnergyDelta, resolveGoal } from '../lib/goals'
import { listSentence, percent } from '../lib/format'
import {
  ACTIVITY,
  LB_PER_KG,
  OBJECTIVE,
  SEX_LABELS,
  suggestedMacros,
  totalExpenditure,
  type ActivityLevel,
  type Objective,
  type TdeeInput,
} from '../lib/tdee'

/** Stand-ins when a profile has not filled its body details in yet. */
const TODAY = new Date().toISOString().slice(0, 10)
const DEFAULT_AGE = 30
const DEFAULT_WEIGHT_KG = 80
const DEFAULT_HEIGHT_CM = 180

const KIND_LABELS: Record<GoalKind, string> = {
  none: 'No target',
  min: 'At least',
  max: 'At most',
  range: 'Between',
}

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

function GoalRow({ macro, goal, onChange }: { macro: MacroKey; goal: MacroGoal; onChange: (g: MacroGoal) => void }) {
  const kind = goalKind(goal)
  const unit = MACRO_UNITS[macro]
  const step = macro === 'calories' ? 10 : 5

  return (
    <div className="goal-row">
      <span className="goal-name">{MACRO_LABELS[macro]}</span>

      <label className="sr-only" htmlFor={`kind-${macro}`}>
        Target type for {MACRO_LABELS[macro]}
      </label>
      <select
        id={`kind-${macro}`}
        className="input"
        value={kind}
        onChange={(e) => onChange(changeKind(goal, e.target.value as GoalKind, FALLBACK[macro]))}
      >
        {KIND_ORDER.map((option) => (
          <option key={option} value={option}>
            {KIND_LABELS[option]}
          </option>
        ))}
      </select>

      <span className="goal-inputs">
        {(kind === 'min' || kind === 'range') && (
          <>
            <label className="sr-only" htmlFor={`min-${macro}`}>
              Minimum {MACRO_LABELS[macro]} in {unit}
            </label>
            <input
              id={`min-${macro}`}
              className="input num-sm"
              type="number"
              min={0}
              step={step}
              value={goal.min ?? 0}
              onChange={(e) => onChange({ ...goal, min: Math.max(0, Number(e.target.value) || 0) })}
            />
          </>
        )}
        {kind === 'range' && <span className="row-meta">to</span>}
        {(kind === 'max' || kind === 'range') && (
          <>
            <label className="sr-only" htmlFor={`max-${macro}`}>
              Maximum {MACRO_LABELS[macro]} in {unit}
            </label>
            <input
              id={`max-${macro}`}
              className="input num-sm"
              type="number"
              min={0}
              step={step}
              value={goal.max ?? 0}
              onChange={(e) => onChange({ ...goal, max: Math.max(0, Number(e.target.value) || 0) })}
            />
          </>
        )}
        <span className="row-meta">{kind === 'none' ? 'tracked only' : unit}</span>
      </span>
    </div>
  )
}

export function GoalsPage() {
  const { dispatch } = useStore()
  const profile = useProfile()
  const goals = profile.goals

  const setGoals = (next: Goals) => dispatch({ type: 'goals/set', goals: next })
  const setGoal = (macro: MacroKey, goal: MacroGoal) => setGoals({ ...goals, [macro]: goal })

  const grams = {
    protein: representativeGrams(goals.protein),
    carbs: representativeGrams(goals.carbs),
    fat: representativeGrams(goals.fat),
  }
  const targeted = Object.values(grams).filter((g) => g !== null).length
  const untargeted = (['protein', 'carbs', 'fat'] as const).filter((k) => grams[k] === null)
  const filled = { protein: grams.protein ?? 0, carbs: grams.carbs ?? 0, fat: grams.fat ?? 0 }
  const implied = caloriesFromMacros(filled)
  const split = energySplit(filled)
  const calorieCeiling = goals.calories.max

  /**
   * Who you are is stored on the profile; how hard you train and what you are
   * aiming at are what-ifs, so they stay local. Weight likewise: it defaults to
   * the latest weigh-in and is only held here once deliberately overridden.
   */
  const [tuning, setTuning] = useState<{
    activity: ActivityLevel
    objective: Objective
    weightKg: number | null
  }>({ activity: 'moderate', objective: 'maintain', weightKg: null })

  // The unit preference is shared with the weight tracker, not page-local.
  const imperial = profile.units === 'imperial'
  const setImperial = (next: boolean) =>
    dispatch({ type: 'units/set', units: next ? 'imperial' : 'metric' })

  const loggedWeight = latestEntry(profile.weights)
  const age = ageFrom(profile.body.dob)
  const tdee: TdeeInput = {
    sex: profile.body.sex,
    age: age ?? DEFAULT_AGE,
    weight: tuning.weightKg ?? loggedWeight?.kg ?? DEFAULT_WEIGHT_KG,
    height: profile.body.heightCm ?? DEFAULT_HEIGHT_CM,
    activity: tuning.activity,
    objective: tuning.objective,
  }
  const suggestion = suggestedMacros(tdee)

  /*
    Maintenance is only passed on when every figure behind it is real. The
    estimate above falls back to a default age, height and weight so the page
    always has something to show, but a calorie target built on a guessed age
    would be a invented number wearing a precise face.
  */
  const bodyKnown = age !== null && profile.body.heightCm !== null && loggedWeight !== null
  const maintenance = bodyKnown ? totalExpenditure(tdee) : null

  /*
    What the weight goal asks the day to come to. This is the join between the
    two layers: the goal names a rate, the rate is an energy deficit or
    surplus, and that lands on top of maintenance as a number of calories.
  */
  const goalRate = profile.weightGoal
    ? resolveGoal(profile.weightGoal, loggedWeight?.kg ?? null).rateKgPerWeek
    : null
  const goalCalories =
    maintenance !== null && goalRate !== null ? maintenance + dailyEnergyDelta(goalRate) : null

  const setBody = (patch: Partial<Body>) =>
    dispatch({ type: 'profile/update', profile: { ...profile, body: { ...profile.body, ...patch } } })

  const setWeight = (raw: string) => {
    const value = Number(raw) || 0
    setTuning({ ...tuning, weightKg: imperial ? value / LB_PER_KG : value })
  }

  const shownWeight = imperial ? Math.round(tdee.weight * LB_PER_KG) : Math.round(tdee.weight)
  // Imperial height is two boxes, so it is edited a part at a time and the whole
  // re-read from centimeters — which is what normalizes 5'13" to 6'1".
  const shownFeetInches = toFeetInches(tdee.height)
  const setHeightPart = (part: 'feet' | 'inches', raw: string) => {
    const value = Math.max(0, Math.floor(Number(raw) || 0))
    const next = { ...shownFeetInches, [part]: value }
    setBody({ heightCm: fromFeetInches(next.feet, next.inches) })
  }

  const activeTemplate = matchingTemplate(goals)

  /**
   * The estimate only rewrites the figures inside bounds that already exist, so
   * applying it never adds a target for a macro left deliberately free.
   */
  function applySuggestion() {
    setGoals(
      applyNumbers(goals, {
        calories: suggestion.calories,
        protein: suggestion.protein,
        carbs: suggestion.carbs,
        fat: suggestion.fat,
      }),
    )
  }

  const suggestionTouches = MACRO_KEYS.filter((macro) => goalKind(goals[macro]) !== 'none')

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
        onSave={(goal) => dispatch({ type: 'weightGoal/set', goal })}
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
                How the day divides. The calories come from the weight goal above; the split
                between protein, carbs and fat is yours.
              </p>
            </div>
          </div>

          {goalCalories !== null && (
            <section className="card">
              <div className="card-head">
                <h2>Calories from your weight goal</h2>
              </div>
              <p className="goal-statement">
                <strong>{`${Math.round(goalCalories).toLocaleString()} cal a day`}</strong>
              </p>
              {calorieCeiling !== null && Math.abs(calorieCeiling - goalCalories) < 1 ? (
                <p className="hint">Your calorie ceiling matches it.</p>
              ) : (
                <>
                  <p className="hint">
                    {calorieCeiling === null
                      ? 'Your calorie ceiling is not set, so nothing is holding the day to this.'
                      : `Your calorie ceiling is ${Math.round(calorieCeiling).toLocaleString()} cal, which asks for a different rate than the goal does.`}
                  </p>
                  <div className="inline form-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setGoals({ ...goals, calories: atMost(Math.round(goalCalories)) })}
                    >
                      Use the goal's figure
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          <div className="tiles">
            {MACRO_KEYS.map((macro) => (
              <MacroTile key={macro} macro={macro} value={representativeGrams(goals[macro])} goal={goals[macro]} />
            ))}
          </div>

      <div className="split">
        <div className="stack" style={{ gap: '1.25rem' }}>
          <section className="card">
            <div className="card-head">
              <h2>Daily bounds</h2>
            </div>
            <div className="goal-rows">
              {MACRO_KEYS.map((macro) => (
                <GoalRow key={macro} macro={macro} goal={goals[macro]} onChange={(g) => setGoal(macro, g)} />
              ))}
            </div>

            <p className="card-sub" style={{ marginTop: '1rem', marginBottom: 0 }}>
              A macro set to <strong>no target</strong> is still counted and shown everywhere — it just is not judged,
              and the planner will not try to fill it.
            </p>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Energy from your bounds</h2>
            </div>
            {/* An untargeted macro has no figure, so a split drawn without it
                would misstate the diet. Say so instead of plotting a gap. */}
            {targeted === 3 ? (
              <>
                <EnergySplitBar macros={{ ...filled, calories: implied, fiber: 0 }} />
                <p className="card-sub" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
                  Taking{' '}
                  {listSentence(
                    (['protein', 'carbs', 'fat'] as const).map(
                      (k) => `${MACRO_LABELS[k].toLowerCase()} ${describeGoal(goals[k], 'g')}`,
                    ),
                  )}
                  , the grams come to {implied.toLocaleString()} cal — {percent(split.protein)} /{' '}
                  {percent(split.carbs)} / {percent(split.fat)}.
                  {calorieCeiling !== null && implied > calorieCeiling + 25 && (
                    <>
                      {' '}
                      That is {Math.round(implied - calorieCeiling).toLocaleString()} cal above your calorie ceiling,
                      so the bounds cannot all be satisfied at once.
                    </>
                  )}
                </p>
              </>
            ) : (
              <p className="card-sub" style={{ marginBottom: 0 }}>
                {sentenceCase(listSentence(untargeted.map((k) => MACRO_LABELS[k].toLowerCase())))}{' '}
                {untargeted.length === 1 ? 'has' : 'have'} no target, so there is no split to draw — the bounds you have
                set account for {implied.toLocaleString()} cal of the day
                {calorieCeiling !== null && <> out of a ceiling of {calorieCeiling.toLocaleString()}</>}, and the rest is
                whatever you eat.
              </p>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Starting points</h2>
            </div>
            <p className="card-sub">
              Different people bound different things. Pick a shape to start from and then adjust any row above — this
              rewrites which macros have targets, keeping your calorie and protein figures.
            </p>
            <div className="stack">
              {GOAL_TEMPLATES.map((template) => {
                const isActive = activeTemplate?.id === template.id
                return (
                  <button
                    key={template.id}
                    type="button"
                    className={`row-card${isActive ? ' is-selected' : ''}`}
                    style={{ cursor: 'pointer', textAlign: 'left' }}
                    aria-pressed={isActive}
                    onClick={() => setGoals(template.build(anchorFrom(goals, { calories: FALLBACK.calories, protein: FALLBACK.protein })))}
                  >
                    <span className="row-main">
                      <span className="row-title">
                        {template.name}
                        {isActive && <span className="tag" style={{ marginLeft: '0.5rem' }}>current</span>}
                      </span>
                      <span className="row-meta">{template.description}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        <section className="card">
          <div className="card-head">
            <h2>Work out a target</h2>
          </div>
          <p className="card-sub">
            Mifflin-St Jeor resting rate, scaled by activity. An estimate to start from, not a prescription — adjust it
            against how your weight actually moves over a few weeks.
          </p>

          <div className="inline" style={{ marginBottom: '0.75rem' }}>
            <button type="button" className="chip" aria-pressed={!imperial} onClick={() => setImperial(false)}>
              kg / cm
            </button>
            <button type="button" className="chip" aria-pressed={imperial} onClick={() => setImperial(true)}>
              lb / ft in
            </button>
          </div>

          <div className="field-row">
            <div className="field field-grow">
              <label htmlFor="tdee-sex">Sex</label>
              <select id="tdee-sex" value={tdee.sex} onChange={(e) => setBody({ sex: e.target.value as Sex })}>
                {(Object.keys(SEX_LABELS) as Sex[]).map((key) => (
                  <option key={key} value={key}>
                    {SEX_LABELS[key]}
                  </option>
                ))}
              </select>
              {tdee.sex === 'unspecified' && <span className="hint">Midway between the two the formula fits</span>}
            </div>
            <div className="field field-grow">
              <label htmlFor="tdee-dob">Date of birth</label>
              <input
                id="tdee-dob"
                type="date"
                max={TODAY}
                value={profile.body.dob ?? ''}
                onChange={(e) => setBody({ dob: e.target.value || null })}
              />
              <span className="hint">
                {age === null ? `No date set — estimating at ${DEFAULT_AGE}` : `${age} years old`}
              </span>
            </div>
            <div className="field field-wide">
              <label htmlFor="tdee-weight">Weight</label>
              <div className="field-inline">
                <input id="tdee-weight" type="number" min={0} value={shownWeight} onChange={(e) => setWeight(e.target.value)} />
                <span aria-hidden="true">{imperial ? 'lb' : 'kg'}</span>
                {loggedWeight && Math.abs(loggedWeight.kg - tdee.weight) > 0.05 && (
                  <button type="button" className="btn btn-sm" onClick={() => setTuning({ ...tuning, weightKg: null })}>
                    Use my latest weigh-in ({formatWeight(loggedWeight.kg, profile.units)})
                  </button>
                )}
              </div>
            </div>
            <div className={imperial ? 'field field-wide' : 'field'}>
              <label htmlFor="tdee-height">Height</label>
              {imperial ? (
                <>
                  <div className="unit-split">
                    <input
                      id="tdee-height"
                      type="number"
                      min={0}
                      value={shownFeetInches.feet}
                      onChange={(e) => setHeightPart('feet', e.target.value)}
                      aria-label="Height, feet"
                    />
                    <span aria-hidden="true">ft</span>
                    <input
                      id="tdee-height-in"
                      type="number"
                      min={0}
                      value={shownFeetInches.inches}
                      onChange={(e) => setHeightPart('inches', e.target.value)}
                      aria-label="Height, inches"
                    />
                    <span aria-hidden="true">in</span>
                  </div>
                  <span className="hint">{formatHeight(tdee.height, profile.units)}</span>
                </>
              ) : (
                <>
                  <input
                    id="tdee-height"
                    type="number"
                    min={0}
                    value={Math.round(tdee.height)}
                    onChange={(e) => setBody({ heightCm: Math.max(0, Number(e.target.value) || 0) })}
                  />
                  <span className="hint">cm</span>
                </>
              )}
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.75rem' }}>
            <label htmlFor="tdee-activity">Activity</label>
            <select
              id="tdee-activity"
              value={tdee.activity}
              onChange={(e) => setTuning({ ...tuning, activity: e.target.value as ActivityLevel })}
            >
              {(Object.keys(ACTIVITY) as ActivityLevel[]).map((key) => (
                <option key={key} value={key}>
                  {ACTIVITY[key].label} — {ACTIVITY[key].hint}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ marginTop: '0.75rem' }}>
            <label htmlFor="tdee-objective">Objective</label>
            <select
              id="tdee-objective"
              value={tdee.objective}
              onChange={(e) => setTuning({ ...tuning, objective: e.target.value as Objective })}
            >
              {(Object.keys(OBJECTIVE) as Objective[]).map((key) => (
                <option key={key} value={key}>
                  {OBJECTIVE[key].label} — {OBJECTIVE[key].hint}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--grid)' }}>
            <span className="label">Suggested</span>
            <p style={{ fontVariantNumeric: 'tabular-nums', marginTop: '0.35rem' }}>
              <strong style={{ fontSize: '1.25rem' }}>{suggestion.calories.toLocaleString()} cal</strong>
              <span style={{ color: 'var(--text-secondary)' }}>
                {' '}
                · protein {suggestion.protein} g · carbs {suggestion.carbs} g · fat {suggestion.fat} g
              </span>
            </p>
            <p className="card-sub" style={{ marginTop: '0.35rem' }}>
              Maintenance is about {Math.round(totalExpenditure(tdee)).toLocaleString()} cal. Protein is set from
              bodyweight and fat held at a quarter of energy; carbs take the remainder.
            </p>
            <button type="button" className="btn btn-primary" onClick={applySuggestion} disabled={suggestionTouches.length === 0}>
              {suggestionTouches.length === 0
                ? 'Nothing to apply — no bounds set'
                : `Apply to my ${listSentence(suggestionTouches.map((m) => MACRO_LABELS[m].toLowerCase()))} bounds`}
            </button>
            <p className="card-sub" style={{ marginTop: '0.5rem', marginBottom: 0 }}>
              This changes the figures inside the bounds you already have and adds none — a macro left with no target
              stays that way.
            </p>
          </div>
        </section>
      </div>
        </>
      )}
    </>
  )
}
