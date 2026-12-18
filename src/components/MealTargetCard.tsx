import { useState } from 'react'
import type { Goals, Macros } from '../types'
import { MacroMeter } from './viz'
import {
  borrowedFrom,
  describeTarget,
  MEAL_COUNTS,
  mealTarget,
  recommendMeals,
  slotGoals,
} from '../lib/mealTargets'
import { plural } from '../lib/format'
import { hasTarget } from '../lib/macros'

/**
 * What one meal should look like, and whether this one does.
 *
 * The Meals page could already say what a meal contains and what share of the
 * day it uses, but not what it was supposed to be — which left the actual
 * question of building a meal, "is this one the right size?", answered by
 * dividing in your head. This is that division, done against the evidence on
 * how protein wants to be spread rather than arbitrarily.
 *
 * How many meals a day is a choice, not a fact about the person, so it is a
 * control rather than a stored setting: the recommendation is the starting
 * point and switching between counts is how you see what the day looks like
 * eaten three ways instead of four.
 */
export function MealTargetCard({
  totals,
  goals,
  bodyKg,
}: {
  totals: Macros
  goals: Goals
  /** Latest weigh-in, which scales the per-meal protein dose. Null if none. */
  bodyKg: number | null
}) {
  const recommended = recommendMeals(goals, bodyKg)
  const [picked, setPicked] = useState<number | null>(null)
  const meals = picked ?? recommended ?? MEAL_COUNTS[0]

  const target = mealTarget(goals, bodyKg, meals)
  const slot = slotGoals(target)
  const borrowed = borrowedFrom(totals, target)
  const bounded = hasTarget(goals.calories) || hasTarget(goals.protein)

  if (!bounded) {
    return (
      <div className="card">
        <div className="card-head">
          <h3>Against one meal</h3>
        </div>
        <p className="card-sub" style={{ marginBottom: 0 }}>
          Set a calorie ceiling or a protein floor on the Goals page and this becomes a figure to build each
          meal against.
        </p>
      </div>
    )
  }

  return (
    <div className="card">
      <div className="card-head">
        <h3>Against one meal</h3>
      </div>
      <p className="card-sub">
        Your day divided by how often you eat. Protein splits evenly because each meal is a separate
        stimulus; energy splits evenly only for convenience, which is why it has a band and protein does
        not.
      </p>

      <div className="pace-options" role="group" aria-label="Meals a day">
        {MEAL_COUNTS.map((count) => {
          const option = mealTarget(goals, bodyKg, count)
          const figures = [
            option.calories === null ? null : `${Math.round(option.calories).toLocaleString()} cal`,
            option.protein === null ? null : `${Math.round(option.protein)} g protein`,
            option.gPerKg === null ? null : `${option.gPerKg.toFixed(2)} g/kg`,
          ].filter((part): part is string => part !== null)

          return (
            <button
              key={count}
              type="button"
              className="meal-option"
              aria-pressed={count === meals}
              onClick={() => setPicked(count)}
            >
              <span className="pace-name">
                {plural(count, 'meal')}
                {count === recommended && <span className="kind-flag">suggested</span>}
              </span>
              <span className="row-meta">{figures.join(' · ')}</span>
            </button>
          )
        })}
      </div>

      <p className="hint">{describeTarget(target)}</p>

      <div className="stack" style={{ gap: '1rem', marginTop: '1rem' }}>
        <MacroMeter macro="calories" value={totals.calories} goal={slot.calories} />
        <MacroMeter macro="protein" value={totals.protein} goal={slot.protein} />
      </div>

      {borrowed > 0 && (
        <p className="card-sub" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
          {`This meal runs ${Math.round(borrowed).toLocaleString()} cal over an even share, which the day's other ${plural(meals - 1, 'meal')} have to give back. The band allows it; the ceiling still holds.`}
        </p>
      )}

      {bodyKg === null && (
        <p className="card-sub" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
          No weigh-in yet, so the per-meal protein band is the generic one for an average adult rather than
          one scaled to you. Log a weight and it sharpens.
        </p>
      )}
    </div>
  )
}
