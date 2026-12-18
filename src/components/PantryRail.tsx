import { useMemo, useState } from 'react'
import { useStore } from '../state/useStore'
import type { Ingredient, Meal } from '../types'
import { macrosForQuantity } from '../lib/macros'
import { defaultQuantity, INGREDIENT_MIME } from '../lib/pantry'
import { trim } from '../lib/format'

/**
 * The whole pantry, beside the meal being built.
 *
 * It replaces a search box that showed six results only once you had typed
 * something, which made adding an ingredient a thing you had to already know
 * the name of. A standing list is browsable: the filter narrows it when you do
 * know, and the rest of the time you can simply look at what is there.
 *
 * Every row is a button that is also draggable. Dragging is the gesture this
 * was asked for, but it is a mouse-only one and cannot be the only way in —
 * clicking or pressing Enter on the same row adds it, so the list stays usable
 * from the keyboard and by anyone a drag would exclude.
 */
export function PantryRail({ meal }: { meal: Meal }) {
  const { state, dispatch } = useStore()
  const [query, setQuery] = useState('')

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return state.ingredients
    return state.ingredients.filter((i) => i.name.toLowerCase().includes(needle))
  }, [state.ingredients, query])

  // Which ingredients the meal already holds, so the list can say so rather
  // than letting you wonder whether the last drag landed.
  const inMeal = useMemo(() => new Set(meal.items.map((item) => item.ingredientId)), [meal.items])

  function add(ingredient: Ingredient) {
    dispatch({
      type: 'meal/addItem',
      mealId: meal.id,
      ingredientId: ingredient.id,
      quantity: defaultQuantity(ingredient),
    })
  }

  return (
    <aside className="card pantry">
      <div className="card-head">
        <h3>Pantry</h3>
      </div>
      <div className="field">
        <label className="sr-only" htmlFor="pantry-filter">
          Filter the pantry
        </label>
        <input
          id="pantry-filter"
          type="search"
          placeholder="Filter — chicken, oats, oil…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <p className="card-sub pantry-hint">Drag onto the meal, or click to add.</p>

      {matches.length === 0 ? (
        <p className="empty">No pantry match. Add it on the Ingredients page first.</p>
      ) : (
        <ul className="pantry-list">
          {matches.map((ingredient) => {
            const quantity = defaultQuantity(ingredient)
            const per = macrosForQuantity(ingredient, quantity)
            return (
              <li key={ingredient.id}>
                <button
                  type="button"
                  className="pantry-item"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(INGREDIENT_MIME, ingredient.id)
                    // A plain-text fallback so the drag is not inert elsewhere.
                    e.dataTransfer.setData('text/plain', ingredient.name)
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                  onClick={() => add(ingredient)}
                >
                  <span className="pantry-name">
                    {ingredient.name}
                    {inMeal.has(ingredient.id) && <span className="pantry-flag">in meal</span>}
                  </span>
                  <span className="row-meta">
                    {trim(quantity)} {ingredient.servingUnit} · {Math.round(per.calories)} cal ·{' '}
                    {trim(per.protein)}P / {trim(per.carbs)}C / {trim(per.fat)}F
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}
