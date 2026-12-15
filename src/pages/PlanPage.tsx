import { useMemo, useState } from 'react'
import { useProfile, useStore } from '../state/useStore'
import { SLOTS, type MealPlan, type Slot } from '../types'
import {
  MACRO_KEYS,
  MACRO_LABELS,
  MACRO_UNITS,
  macrosForMeal,
  macrosForPlan,
  scaleMacros,
  statusForGoal,
} from '../lib/macros'
import { EnergySplitBar, MacroMeter, MacroTable, StatusPill } from '../components/viz'
import { markStyle } from '../lib/palette'
import { FitFinder } from '../components/FitFinder'
import { trim } from '../lib/format'

function AddMealToSlot({ plan, slot }: { plan: MealPlan; slot: Slot }) {
  const { state, dispatch, ingredientsById } = useStore()
  const [value, setValue] = useState('')

  return (
    <div className="inline" style={{ marginTop: '0.45rem' }}>
      <label className="sr-only" htmlFor={`add-${slot}`}>
        Add a meal to {slot}
      </label>
      <select
        id={`add-${slot}`}
        className="input"
        style={{ maxWidth: '18rem' }}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value="">Add a meal…</option>
        {state.meals.map((meal) => {
          const macros = macrosForMeal(meal, ingredientsById)
          return (
            <option key={meal.id} value={meal.id}>
              {meal.name} — {Math.round(macros.calories)} cal
            </option>
          )
        })}
      </select>
      <button
        type="button"
        className="btn btn-sm"
        disabled={!value}
        onClick={() => {
          dispatch({ type: 'plan/addEntry', planId: plan.id, mealId: value, slot })
          setValue('')
        }}
      >
        Add
      </button>
    </div>
  )
}

function PlanBoard({ plan }: { plan: MealPlan }) {
  const { dispatch, mealsById, ingredientsById } = useStore()

  return (
    <div>
      {SLOTS.map((slot) => {
        const entries = plan.entries.filter((e) => e.slot === slot)
        return (
          <div className="slot-group" key={slot}>
            <h3 className="slot-title">{slot}</h3>
            <div className="stack">
              {entries.map((entry) => {
                const meal = mealsById.get(entry.mealId)
                if (!meal) return null
                const macros = scaleMacros(macrosForMeal(meal, ingredientsById), entry.servings)
                return (
                  <div className="row-card" key={entry.id}>
                    <span className="row-main">
                      <span className="row-title">{meal.name}</span>
                      <span className="row-meta">
                        {Math.round(macros.calories)} cal · {Math.round(macros.protein)}P /{' '}
                        {Math.round(macros.carbs)}C / {Math.round(macros.fat)}F
                      </span>
                    </span>

                    <span className="inline" style={{ flexWrap: 'nowrap' }}>
                      <label className="sr-only" htmlFor={`servings-${entry.id}`}>
                        Servings of {meal.name}
                      </label>
                      <input
                        id={`servings-${entry.id}`}
                        className="input num-sm"
                        type="number"
                        min={0}
                        step={0.25}
                        value={entry.servings}
                        onChange={(e) =>
                          dispatch({
                            type: 'plan/setEntryServings',
                            planId: plan.id,
                            entryId: entry.id,
                            servings: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <span className="row-meta">× serving</span>
                    </span>

                    <label className="sr-only" htmlFor={`slot-${entry.id}`}>
                      Move {meal.name} to another slot
                    </label>
                    <select
                      id={`slot-${entry.id}`}
                      className="input"
                      style={{ width: 'auto' }}
                      value={entry.slot}
                      onChange={(e) =>
                        dispatch({
                          type: 'plan/setEntrySlot',
                          planId: plan.id,
                          entryId: entry.id,
                          slot: e.target.value as Slot,
                        })
                      }
                    >
                      {SLOTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="btn btn-sm btn-ghost btn-danger"
                      aria-label={`Remove ${meal.name} from ${slot}`}
                      onClick={() => dispatch({ type: 'plan/removeEntry', planId: plan.id, entryId: entry.id })}
                    >
                      Remove
                    </button>
                  </div>
                )
              })}
              {entries.length === 0 && <p className="empty">Nothing in {slot.toLowerCase()} yet.</p>}
            </div>
            <AddMealToSlot plan={plan} slot={slot} />
          </div>
        )
      })}
    </div>
  )
}

export function PlanPage() {
  const { dispatch, mealsById, ingredientsById, activePlan } = useStore()
  const profile = useProfile()
  const [newName, setNewName] = useState('')

  const goals = profile.goals
  const totals = useMemo(
    () => (activePlan ? macrosForPlan(activePlan, mealsById, ingredientsById) : null),
    [activePlan, mealsById, ingredientsById],
  )

  const rows = useMemo(() => {
    if (!activePlan) return []
    return activePlan.entries.map((entry) => {
      const meal = mealsById.get(entry.mealId)
      const macros = meal
        ? scaleMacros(macrosForMeal(meal, ingredientsById), entry.servings)
        : { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
      return {
        label: meal?.name ?? 'Missing meal',
        detail: `${entry.slot} · ${trim(entry.servings)}× serving`,
        macros,
      }
    })
  }, [activePlan, mealsById, ingredientsById])

  function createPlan(event: React.FormEvent) {
    event.preventDefault()
    dispatch({ type: 'plan/add', name: newName.trim() || 'New plan' })
    setNewName('')
  }

  if (!activePlan || !totals) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1>Meal plan</h1>
            <p>Combine meals into a day and check it against the bounds you set.</p>
          </div>
          <form className="inline" onSubmit={createPlan}>
            <label className="sr-only" htmlFor="new-plan">
              New plan name
            </label>
            <input id="new-plan" className="input" placeholder="New plan name" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button type="submit" className="btn btn-primary">
              Add plan
            </button>
          </form>
        </div>
        <p className="empty">No plans yet. Create one to start laying out a day.</p>
      </>
    )
  }

  const calorieStatus = statusForGoal(totals.calories, goals.calories)

  /** Names what is actually outside its bounds, in the bound's own terms. */
  const offTarget = MACRO_KEYS.flatMap((key) => {
    const goal = goals[key]
    const status = statusForGoal(totals[key], goal)
    const unit = MACRO_UNITS[key]
    const name = MACRO_LABELS[key].toLowerCase()
    if (status === 'short') {
      return [`${name} ${Math.round(goal.min! - totals[key]).toLocaleString()} ${unit} short`]
    }
    if (status === 'over') {
      return [`${name} ${Math.round(totals[key] - goal.max!).toLocaleString()} ${unit} over`]
    }
    return []
  })

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Meal plan</h1>
          <p>Combine meals into a day, then read it against the bounds you set.</p>
        </div>
        <form className="inline" onSubmit={createPlan}>
          <label className="sr-only" htmlFor="new-plan">
            New plan name
          </label>
          <input id="new-plan" className="input" placeholder="New plan name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button type="submit" className="btn">
            Add plan
          </button>
        </form>
      </div>

      <div className="chips">
        {profile.plans.map((plan) => (
          <button
            key={plan.id}
            type="button"
            className="chip"
            aria-pressed={plan.id === activePlan.id}
            onClick={() => dispatch({ type: 'plan/setActive', id: plan.id })}
          >
            {plan.name}
          </button>
        ))}
      </div>

      <div className="split">
        <section className="stack" style={{ gap: '1.25rem' }}>
          <div className="card">
            <div className="card-head">
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="plan-name">Plan name</label>
                <input
                  id="plan-name"
                  value={activePlan.name}
                  onChange={(e) => dispatch({ type: 'plan/rename', id: activePlan.id, name: e.target.value })}
                />
              </div>
              <button
                type="button"
                className="btn btn-sm btn-ghost btn-danger"
                style={{ alignSelf: 'flex-end' }}
                onClick={() => {
                  if (window.confirm(`Delete the plan "${activePlan.name}"? The meals in it are kept.`)) {
                    dispatch({ type: 'plan/remove', id: activePlan.id })
                  }
                }}
              >
                Delete plan
              </button>
            </div>

            <PlanBoard plan={activePlan} />
          </div>

          <div>
            <div className="card-head">
              <h2>Every line in the plan</h2>
            </div>
            <MacroTable rows={rows} totals={totals} caption={`Each meal in ${activePlan.name} with the day's total`} />
          </div>
        </section>

        <section className="stack" style={{ gap: '1.25rem' }}>
          <div className="card">
            <div className="card-head">
              <h2>Against your bounds</h2>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <span className="tile-label">
                <span className="dot" style={markStyle('calories')} aria-hidden="true" />
                Calories in this plan
              </span>
              <div className="hero">
                {Math.round(totals.calories).toLocaleString()}
                <span className="hero-unit">cal</span>
              </div>
              <div style={{ marginTop: '0.3rem' }}>
                <StatusPill status={calorieStatus}>
                  {calorieStatus === 'over'
                    ? `${Math.round(totals.calories - goals.calories.max!).toLocaleString()} cal over the ceiling`
                    : calorieStatus === 'short'
                      ? `${Math.round(goals.calories.min! - totals.calories).toLocaleString()} cal to go`
                      : calorieStatus === 'untracked'
                        ? 'No calorie target set'
                        : goals.calories.max !== null
                          ? `${Math.round(goals.calories.max - totals.calories).toLocaleString()} cal of room left`
                          : 'Floor cleared'}
                </StatusPill>
              </div>
            </div>

            <div className="meters">
              <MacroMeter macro="calories" value={totals.calories} goal={goals.calories} />
              <MacroMeter macro="protein" value={totals.protein} goal={goals.protein} />
              <MacroMeter macro="carbs" value={totals.carbs} goal={goals.carbs} />
              <MacroMeter macro="fat" value={totals.fat} goal={goals.fat} />
            </div>

            <p className="card-sub" style={{ marginTop: '1rem', marginBottom: 0 }}>
              {offTarget.length === 0
                ? 'Every bound satisfied.'
                : `Outside bounds: ${offTarget.join(' · ')}.`}{' '}
              Fiber {trim(totals.fiber)} g.
            </p>
          </div>

          <FitFinder plan={activePlan} totals={totals} goals={goals} />

          <div className="card">
            <div className="card-head">
              <h3>Energy split</h3>
            </div>
            <EnergySplitBar macros={totals} />
          </div>
        </section>
      </div>
    </>
  )
}
