import { useStore } from '../state/useStore'
import type { Goals, Macros, MealPlan } from '../types'
import { budgetFor, hasWorkLeft, rankIngredients, rankMeals } from '../lib/fit'
import { listSentence, percent, trim } from '../lib/format'
import { MACRO_ADJECTIVES, MACRO_LABELS, MACRO_UNITS, statusForGoal } from '../lib/macros'
import { StatusPill } from './viz'

/**
 * The reverse view: start from what the day still needs and let the pantry
 * answer. Each suggestion is the portion that moves all three macro gaps
 * closest to zero at once, with the share of the gap it closes.
 */
export function FitFinder({ plan, totals, goals }: { plan: MealPlan; totals: Macros; goals: Goals }) {
  const { state, dispatch, ingredientsById } = useStore()

  const budget = budgetFor(goals, totals)
  const calorieStatus = statusForGoal(totals.calories, goals.calories)

  const mealFits = rankMeals(state.meals, ingredientsById, budget, 3)
  const ingredientFits = rankIngredients(state.ingredients, budget, 6)

  /** Reads back the ceiling that is capping portions, when one is. */
  const capNote = (limitedBy: keyof typeof budget.room | null) =>
    limitedBy === null ? null : `capped by the ${MACRO_ADJECTIVES[limitedBy]} ceiling`

  if (!hasWorkLeft(budget)) {
    return (
      <section className="card">
        <div className="card-head">
          <h3>What fits what's left</h3>
        </div>
        <p className="card-sub" style={{ marginBottom: 0 }}>
          Every floor is cleared — there is nothing the plan still has to reach.
        </p>
        <div style={{ marginTop: '0.6rem' }}>
          <StatusPill status={calorieStatus}>
            {calorieStatus === 'over'
              ? `${Math.round(totals.calories - goals.calories.max!).toLocaleString()} cal over the ceiling`
              : calorieStatus === 'untracked'
                ? 'No calorie target set'
                : goals.calories.max !== null
                  ? `${Math.round(goals.calories.max - totals.calories).toLocaleString()} cal of room left`
                  : 'Calorie floor cleared'}
          </StatusPill>
        </div>
      </section>
    )
  }

  return (
    <section className="card">
      <div className="card-head">
        <h3>What fits what's left</h3>
      </div>
      <p className="card-sub">
        Still to reach:{' '}
        {listSentence(
          (['protein', 'carbs', 'fat'] as const)
            .filter((key) => budget.need[key] > 0.5)
            .map((key) => `${Math.round(budget.need[key])} ${MACRO_UNITS[key]} ${MACRO_LABELS[key].toLowerCase()}`),
        )}
        .
        {budget.room.calories !== Number.POSITIVE_INFINITY && (
          <> Room under the calorie ceiling: {Math.round(budget.room.calories).toLocaleString()} cal.</>
        )}
      </p>

      {mealFits.length > 0 && (
        <>
          <span className="label">Meals</span>
          <div className="stack" style={{ marginTop: '0.45rem', marginBottom: '1rem' }}>
            {mealFits.map((fit) => (
              <div className="row-card" key={fit.item.id}>
                <span className="row-main">
                  <span className="row-title">{fit.item.name}</span>
                  <span className="row-meta">
                    {trim(fit.quantity)}× serving · {Math.round(fit.macros.calories)} cal ·{' '}
                    {Math.round(fit.macros.protein)}P / {Math.round(fit.macros.carbs)}C / {Math.round(fit.macros.fat)}F
                    {capNote(fit.limitedBy) && <> · {capNote(fit.limitedBy)}</>}
                  </span>
                </span>
                <span className="fit-score">{percent(fit.closes)}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    dispatch({
                      type: 'plan/addEntry',
                      planId: plan.id,
                      mealId: fit.item.id,
                      slot: 'Snack',
                      servings: fit.quantity,
                    })
                  }
                >
                  Add
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {ingredientFits.length > 0 ? (
        <>
          <span className="label">Single ingredients</span>
          <div className="stack" style={{ marginTop: '0.45rem' }}>
            {ingredientFits.map((fit) => (
              <div className="row-card" key={fit.item.id}>
                <span className="row-main">
                  <span className="row-title">
                    {trim(fit.quantity)} {fit.item.servingUnit} {fit.item.name.toLowerCase()}
                  </span>
                  <span className="row-meta">
                    {Math.round(fit.macros.calories)} cal · {Math.round(fit.macros.protein)}P /{' '}
                    {Math.round(fit.macros.carbs)}C / {Math.round(fit.macros.fat)}F
                    {capNote(fit.limitedBy) && <> · {capNote(fit.limitedBy)}</>}
                  </span>
                </span>
                <span className="fit-score">{percent(fit.closes)}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    dispatch({
                      type: 'plan/addLooseIngredient',
                      planId: plan.id,
                      ingredientId: fit.item.id,
                      quantity: fit.quantity,
                    })
                  }
                >
                  Add
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="empty">
          Nothing in the pantry closes the remaining shortfall without breaking a ceiling. Loosen a ceiling, or add more
          ingredients.
        </p>
      )}

      <p className="card-sub" style={{ marginTop: '0.9rem', marginBottom: 0 }}>
        The percentage is how much of the remaining shortfall that portion closes, measured across protein, carbs and
        fat together rather than one at a time. Portions are trimmed to stay under every ceiling you have set, and
        macros with no target are never chased. Added ingredients land in an "Extras" meal.
      </p>
    </section>
  )
}
