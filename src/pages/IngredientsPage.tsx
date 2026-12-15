import { useMemo, useState } from 'react'
import { useStore } from '../state/useStore'
import { UNITS, type Ingredient, type Unit } from '../types'
import { caloriesFromMacros, macrosForQuantity } from '../lib/macros'
import { trim } from '../lib/format'

type Draft = Omit<Ingredient, 'id'> & { id?: string }

const BLANK: Draft = {
  name: '',
  brand: '',
  servingSize: 1,
  servingUnit: 'oz',
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  fiber: 0,
}

function toDraft(ingredient: Ingredient): Draft {
  return { ...ingredient, brand: ingredient.brand ?? '' }
}

export function IngredientsPage() {
  const { state, dispatch } = useStore()
  const [draft, setDraft] = useState<Draft>(BLANK)
  const [query, setQuery] = useState('')

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return state.ingredients
      .filter(
        (i) =>
          !needle ||
          i.name.toLowerCase().includes(needle) ||
          (i.brand ?? '').toLowerCase().includes(needle),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [state.ingredients, query])

  const impliedCalories = caloriesFromMacros(draft)
  const calorieDrift = impliedCalories - draft.calories
  const isEditing = Boolean(draft.id)

  const setNumber = (key: 'servingSize' | 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber', raw: string) =>
    setDraft((d) => ({ ...d, [key]: Math.max(0, Number(raw) || 0) }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const name = draft.name.trim()
    if (!name) return

    const payload = {
      name,
      brand: draft.brand?.trim() || undefined,
      servingSize: draft.servingSize || 1,
      servingUnit: draft.servingUnit,
      calories: draft.calories,
      protein: draft.protein,
      carbs: draft.carbs,
      fat: draft.fat,
      fiber: draft.fiber,
    }

    if (draft.id) {
      dispatch({ type: 'ingredient/update', ingredient: { ...payload, id: draft.id } })
    } else {
      dispatch({ type: 'ingredient/add', ingredient: payload })
    }
    setDraft(BLANK)
  }

  function remove(ingredient: Ingredient) {
    const usedIn = state.meals.filter((m) => m.items.some((item) => item.ingredientId === ingredient.id))
    const warning =
      usedIn.length > 0
        ? `\n\nIt is used in ${usedIn.length} meal${usedIn.length === 1 ? '' : 's'} (${usedIn
            .map((m) => m.name)
            .join(', ')}) and will be removed from them too.`
        : ''
    if (!window.confirm(`Delete "${ingredient.name}"?${warning}`)) return
    dispatch({ type: 'ingredient/remove', id: ingredient.id })
    if (draft.id === ingredient.id) setDraft(BLANK)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ingredients</h1>
          <p>
            The pantry everything else is built from. Macros describe one reference serving and scale from there, so
            enter them straight off the label.
          </p>
        </div>
      </div>

      <div className="split">
        <section>
          <div className="inline" style={{ marginBottom: '0.75rem' }}>
            <div className="search">
              <label className="sr-only" htmlFor="ing-search">
                Search ingredients
              </label>
              <input
                id="ing-search"
                className="input"
                type="search"
                placeholder="Search by name or brand"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <span className="row-meta">
              {visible.length} of {state.ingredients.length}
            </span>
          </div>


          <div className="table-wrap">
            <table>
              <caption className="sr-only">Ingredients and their macros per reference serving</caption>
              <thead>
                <tr>
                  <th scope="col">Ingredient</th>
                  <th scope="col">Per</th>
                  <th scope="col" className="num">Cal</th>
                  <th scope="col" className="num">Protein</th>
                  <th scope="col" className="num">Carbs</th>
                  <th scope="col" className="num">Fat</th>
                  <th scope="col" className="num">Fiber</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((ingredient) => {
                  // Per-ounce is the one figure comparable across solid foods,
                  // whatever serving size each is listed at.
                  const perOunce =
                    ingredient.servingUnit === 'oz' ? macrosForQuantity(ingredient, 1) : null
                  const meta = [
                    ingredient.brand,
                    perOunce ? `${Math.round(perOunce.calories)} cal per oz` : null,
                  ].filter(Boolean)
                  return (
                    <tr key={ingredient.id}>
                      <td>
                        <div className="row-title">{ingredient.name}</div>
                        {meta.length > 0 && <div className="row-meta">{meta.join(' · ')}</div>}
                      </td>
                      <td className="num">
                        {trim(ingredient.servingSize)} {ingredient.servingUnit}
                      </td>
                      <td className="num">{Math.round(ingredient.calories)}</td>
                      <td className="num">{trim(ingredient.protein)}</td>
                      <td className="num">{trim(ingredient.carbs)}</td>
                      <td className="num">{trim(ingredient.fat)}</td>
                      <td className="num">{trim(ingredient.fiber)}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => setDraft(toDraft(ingredient))}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost btn-danger"
                            onClick={() => remove(ingredient)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ color: 'var(--text-secondary)' }}>
                      No ingredients match that search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>{isEditing ? 'Edit ingredient' : 'Add ingredient'}</h2>
            {isEditing && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setDraft(BLANK)}>
                Cancel
              </button>
            )}
          </div>

          <form onSubmit={submit} className="stack" style={{ gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="ing-name">Name</label>
              <input
                id="ing-name"
                required
                value={draft.name}
                placeholder="Chicken breast, raw"
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="ing-brand">Brand (optional)</label>
              <input
                id="ing-brand"
                value={draft.brand ?? ''}
                onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
              />
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="ing-size">Serving size</label>
                <input
                  id="ing-size"
                  type="number"
                  min={0}
                  step="any"
                  value={draft.servingSize}
                  onChange={(e) => setNumber('servingSize', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="ing-unit">Unit</label>
                <select
                  id="ing-unit"
                  value={draft.servingUnit}
                  onChange={(e) => setDraft({ ...draft, servingUnit: e.target.value as Unit })}
                >
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="card-sub" style={{ margin: 0 }}>
              The macros below describe {trim(draft.servingSize)} {draft.servingUnit} of it.
            </p>

            <div className="field-row">
              <div className="field">
                <label htmlFor="ing-cal">Calories</label>
                <input id="ing-cal" type="number" min={0} step="any" value={draft.calories} onChange={(e) => setNumber('calories', e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="ing-protein">Protein</label>
                <input id="ing-protein" type="number" min={0} step="any" value={draft.protein} onChange={(e) => setNumber('protein', e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="ing-carbs">Carbs</label>
                <input id="ing-carbs" type="number" min={0} step="any" value={draft.carbs} onChange={(e) => setNumber('carbs', e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="ing-fat">Fat</label>
                <input id="ing-fat" type="number" min={0} step="any" value={draft.fat} onChange={(e) => setNumber('fat', e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="ing-fiber">Fiber</label>
                <input id="ing-fiber" type="number" min={0} step="any" value={draft.fiber} onChange={(e) => setNumber('fiber', e.target.value)} />
              </div>
            </div>

            <div className="inline">
              <span className="row-meta">Macros imply {Math.round(impliedCalories)} cal</span>
              {Math.abs(calorieDrift) >= 15 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDraft({ ...draft, calories: Math.round(impliedCalories) })}
                >
                  Use {Math.round(impliedCalories)}
                </button>
              )}
            </div>


            <button type="submit" className="btn btn-primary" disabled={!draft.name.trim()}>
              {isEditing ? 'Save changes' : 'Add to pantry'}
            </button>
          </form>
        </section>
      </div>
    </>
  )
}
