import { useState } from 'react'
import { useProfile, useStore } from '../state/useStore'
import type { Meal } from '../types'
import {
  describeGoal,
  goalScale,
  MACRO_KEYS,
  MACRO_LABELS,
  MACRO_UNITS,
  macrosForMeal,
  macrosForQuantity,
} from '../lib/macros'
import { EnergySplitBar, MacroTile } from '../components/viz'
import { MealTargetCard } from '../components/MealTargetCard'
import { PantryRail } from '../components/PantryRail'
import { defaultQuantity, INGREDIENT_MIME } from '../lib/pantry'
import { latestEntry } from '../lib/weight'
import { percent, trim } from '../lib/format'

function MealEditor({ meal }: { meal: Meal }) {
  const { dispatch, ingredientsById } = useStore()
  const profile = useProfile()
  const totals = macrosForMeal(meal, ingredientsById)
  const goals = profile.goals
  // Tracked so the drop zone can show it will accept what is over it. Dragging
  // across a child element fires dragleave on the parent, so this counts
  // enters and leaves rather than toggling a boolean that would flicker.
  const [dragDepth, setDragDepth] = useState(0)

  /** True only for a drag carrying one of our pantry items. */
  function carriesIngredient(e: React.DragEvent): boolean {
    return e.dataTransfer.types.includes(INGREDIENT_MIME)
  }

  function onDrop(e: React.DragEvent) {
    setDragDepth(0)
    const ingredientId = e.dataTransfer.getData(INGREDIENT_MIME)
    if (!ingredientId) return
    e.preventDefault()
    const ingredient = ingredientsById.get(ingredientId)
    if (!ingredient) return
    dispatch({
      type: 'meal/addItem',
      mealId: meal.id,
      ingredientId,
      quantity: defaultQuantity(ingredient),
    })
  }

  return (
    <div className="meal-layout">
      <PantryRail meal={meal} />

      <section className="stack" style={{ gap: '1.25rem' }}>
        <div className="card">
          <div className="card-head">
            <h2>Build the meal</h2>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => dispatch({ type: 'meal/duplicate', id: meal.id })}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost btn-danger"
              onClick={() => {
                if (window.confirm(`Delete the meal "${meal.name}"? It will also leave any plan it is in.`)) {
                  dispatch({ type: 'meal/remove', id: meal.id })
                }
              }}
            >
              Delete
            </button>
          </div>

          <div className="field">
            <label htmlFor="meal-name">Name</label>
            <input
              id="meal-name"
              value={meal.name}
              onChange={(e) => dispatch({ type: 'meal/update', meal: { ...meal, name: e.target.value } })}
            />
          </div>

          <div className="field" style={{ marginTop: '0.75rem' }}>
            <label htmlFor="meal-notes">Notes</label>
            <textarea
              id="meal-notes"
              value={meal.notes ?? ''}
              placeholder="Cooking notes, whether weights are raw or cooked…"
              onChange={(e) => dispatch({ type: 'meal/update', meal: { ...meal, notes: e.target.value } })}
            />
          </div>
        </div>

        <div
          className={`table-wrap drop-zone${dragDepth > 0 ? ' is-over' : ''}`}
          onDragEnter={(e) => {
            if (carriesIngredient(e)) setDragDepth((d) => d + 1)
          }}
          onDragOver={(e) => {
            // Preventing the default is what marks this a valid drop target.
            if (carriesIngredient(e)) {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
            }
          }}
          onDragLeave={() => setDragDepth((d) => Math.max(0, d - 1))}
          onDrop={onDrop}
        >
          <table>
            <caption className="sr-only">Ingredients in {meal.name} with macros for the quantity used</caption>
            <thead>
              <tr>
                <th scope="col">Ingredient</th>
                <th scope="col" className="num">Amount</th>
                <th scope="col" className="num">Cal</th>
                <th scope="col" className="num">Protein</th>
                <th scope="col" className="num">Carbs</th>
                <th scope="col" className="num">Fat</th>
                <th scope="col"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {meal.items.map((item) => {
                const ingredient = ingredientsById.get(item.ingredientId)
                if (!ingredient) return null
                const macros = macrosForQuantity(ingredient, item.quantity)
                return (
                  <tr key={item.id}>
                    <td>
                      <div className="row-title">{ingredient.name}</div>
                      <div className="row-meta">
                        {Math.round(ingredient.calories)} cal per {trim(ingredient.servingSize)}{' '}
                        {ingredient.servingUnit}
                      </div>
                    </td>
                    <td className="num">
                      <span className="inline" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        <label className="sr-only" htmlFor={`qty-${item.id}`}>
                          Amount of {ingredient.name} in {ingredient.servingUnit}
                        </label>
                        <input
                          id={`qty-${item.id}`}
                          className="input num-sm"
                          type="number"
                          min={0}
                          step="any"
                          value={item.quantity}
                          onChange={(e) =>
                            dispatch({
                              type: 'meal/setItemQuantity',
                              mealId: meal.id,
                              itemId: item.id,
                              quantity: Number(e.target.value) || 0,
                            })
                          }
                        />
                        <span className="row-meta">{ingredient.servingUnit}</span>
                      </span>
                    </td>
                    <td className="num">{Math.round(macros.calories)}</td>
                    <td className="num">{trim(macros.protein)}</td>
                    <td className="num">{trim(macros.carbs)}</td>
                    <td className="num">{trim(macros.fat)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost btn-danger"
                          aria-label={`Remove ${ingredient.name}`}
                          onClick={() => dispatch({ type: 'meal/removeItem', mealId: meal.id, itemId: item.id })}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {meal.items.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--text-secondary)' }}>
                    Nothing in this meal yet — drag an ingredient here from the pantry, or click one.
                  </td>
                </tr>
              )}
            </tbody>
            {meal.items.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={2}>Meal total</td>
                  <td className="num">{Math.round(totals.calories)}</td>
                  <td className="num">{trim(totals.protein)}</td>
                  <td className="num">{trim(totals.carbs)}</td>
                  <td className="num">{trim(totals.fat)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      <section className="stack meal-stats" style={{ gap: '1.25rem' }}>
        <div className="tiles" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, 1fr))' }}>
          <MacroTile macro="calories" value={totals.calories} />
          <MacroTile macro="protein" value={totals.protein} />
          <MacroTile macro="carbs" value={totals.carbs} />
          <MacroTile macro="fat" value={totals.fat} />
        </div>

        <MealTargetCard totals={totals} goals={goals} bodyKg={latestEntry(profile.weights)?.kg ?? null} />

        <div className="card">
          <div className="card-head">
            <h3>Energy split</h3>
          </div>
          <EnergySplitBar macros={totals} />
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Share of your day</h3>
          </div>
          <p className="card-sub">
            Measured against each bound you have set. A macro with no target shows a dash.
          </p>
          <div className="table-wrap" style={{ border: 0 }}>
            <table>
              <caption className="sr-only">This meal measured against each daily bound</caption>
              <thead>
                <tr>
                  <th scope="col">Macro</th>
                  <th scope="col" className="num">This meal</th>
                  <th scope="col">Bound</th>
                  <th scope="col" className="num">Share</th>
                </tr>
              </thead>
              <tbody>
                {MACRO_KEYS.map((macro) => {
                  const goal = goals[macro]
                  const scale = goalScale(goal)
                  const unit = MACRO_UNITS[macro]
                  return (
                    <tr key={macro}>
                      <td>{MACRO_LABELS[macro]}</td>
                      <td className="num">
                        {Math.round(totals[macro])} {unit}
                      </td>
                      <td className="row-meta">{describeGoal(goal, unit)}</td>
                      <td className="num">{scale ? percent((totals[macro] / scale) * 100) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="card-sub" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
            Fiber: {trim(totals.fiber)} g
          </p>
        </div>
      </section>
    </div>
  )
}

export function MealsPage() {
  const { state, dispatch, ingredientsById } = useStore()
  const [selectedId, setSelectedId] = useState<string | null>(state.meals[0]?.id ?? null)
  const [newName, setNewName] = useState('')

  // Falling back to the newest meal keeps the selection valid after a delete or
  // an add without a render-triggering effect.
  const selected =
    state.meals.find((m) => m.id === selectedId) ?? state.meals[state.meals.length - 1] ?? null

  function createMeal(event: React.FormEvent) {
    event.preventDefault()
    const name = newName.trim() || 'New meal'
    dispatch({ type: 'meal/add', name })
    setNewName('')
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Meals</h1>
          <p>Group ingredients into meals you actually cook. Totals update as you change any amount.</p>
        </div>
        <form className="inline" onSubmit={createMeal}>
          <label className="sr-only" htmlFor="new-meal">
            New meal name
          </label>
          <input
            id="new-meal"
            className="input"
            placeholder="New meal name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Add meal
          </button>
        </form>
      </div>

      <div className="chips">
        {state.meals.map((meal) => {
          const macros = macrosForMeal(meal, ingredientsById)
          return (
            <button
              key={meal.id}
              type="button"
              className="chip"
              aria-pressed={meal.id === selected?.id}
              onClick={() => setSelectedId(meal.id)}
            >
              {meal.name} · {Math.round(macros.calories)} cal
            </button>
          )
        })}
      </div>

      {selected ? <MealEditor meal={selected} /> : <p className="empty">No meals yet. Add one to get started.</p>}
    </>
  )
}
