import { describe, expect, it } from 'vitest'
import { EXTRAS_NAME, reducer, type Action } from '../state/reducer'
import { buildDemoState } from './fixtures'
import { atLeast, atMost, NO_GOAL, type AppState } from '../types'
import { macrosForMeal } from '../lib/macros'
import { activeProfileOf } from '../lib/profiles'

/** The profile every personal action applies to. */
const me = (s: AppState) => {
  const found = activeProfileOf(s.profiles, s.activeProfileId)
  if (!found) throw new Error('expected an active profile')
  return found
}

function run(state: AppState, ...actions: Action[]): AppState {
  return actions.reduce(reducer, state)
}

const seed = buildDemoState()

describe('seed data', () => {
  it('builds a coherent starter state', () => {
    expect(seed.ingredients.length).toBeGreaterThan(20)
    expect(seed.meals.length).toBeGreaterThan(0)
    expect(me(seed).plans).toHaveLength(1)
    expect(me(seed).weights.length).toBeGreaterThan(20)
  })

  it('ships a pantry in US customary servings', () => {
    const metric = seed.ingredients.filter((i) => i.servingUnit === 'g' || i.servingUnit === 'ml')
    expect(metric).toHaveLength(0)
  })

  it('logs sample weigh-ins in order, ending today', () => {
    const times = me(seed).weights.map((w) => Date.parse(w.at))
    expect([...times].sort((a, b) => a - b)).toEqual(times)
    expect(Date.now() - times[times.length - 1]).toBeLessThan(2 * 86_400_000)
  })

  it('has no meal line pointing at a missing ingredient', () => {
    const ids = new Set(seed.ingredients.map((i) => i.id))
    for (const meal of seed.meals) {
      for (const item of meal.items) {
        expect(ids.has(item.ingredientId)).toBe(true)
      }
    }
  })

  it('has no plan entry pointing at a missing meal', () => {
    const ids = new Set(seed.meals.map((m) => m.id))
    for (const plan of me(seed).plans) {
      for (const entry of plan.entries) {
        expect(ids.has(entry.mealId)).toBe(true)
      }
    }
  })
})

describe('ingredient actions', () => {
  it('adds an ingredient with a generated id', () => {
    const next = run(seed, {
      type: 'ingredient/add',
      ingredient: {
        name: 'Kefir', servingSize: 100, servingUnit: 'ml',
        calories: 60, protein: 3.3, carbs: 4.5, fat: 3.2, fiber: 0,
      },
    })
    expect(next.ingredients).toHaveLength(seed.ingredients.length + 1)
    expect(next.ingredients.at(-1)?.id).toBeTruthy()
    expect(next.ingredients.at(-1)?.name).toBe('Kefir')
  })

  it('removing an ingredient also strips it out of every meal', () => {
    const target = seed.ingredients.find((i) => i.name === 'Rolled oats')!
    const before = seed.meals.filter((m) => m.items.some((i) => i.ingredientId === target.id))
    expect(before.length).toBeGreaterThan(0)

    const next = run(seed, { type: 'ingredient/remove', id: target.id })
    expect(next.ingredients.some((i) => i.id === target.id)).toBe(false)
    expect(next.meals.some((m) => m.items.some((i) => i.ingredientId === target.id))).toBe(false)
  })

  it('leaves other state untouched when updating one ingredient', () => {
    const target = seed.ingredients[0]
    const next = run(seed, { type: 'ingredient/update', ingredient: { ...target, protein: 99 } })
    expect(next.ingredients[0].protein).toBe(99)
    expect(next.meals).toBe(seed.meals)
  })
})

describe('meal actions', () => {
  it('tops up an existing line instead of duplicating the ingredient', () => {
    const meal = seed.meals[0]
    const existing = meal.items[0]
    const next = run(seed, {
      type: 'meal/addItem',
      mealId: meal.id,
      ingredientId: existing.ingredientId,
      quantity: 10,
    })
    const updated = next.meals.find((m) => m.id === meal.id)!
    expect(updated.items).toHaveLength(meal.items.length)
    expect(updated.items[0].quantity).toBe(existing.quantity + 10)
  })

  it('appends a new line for an ingredient not already in the meal', () => {
    const meal = seed.meals[0]
    const fresh = seed.ingredients.find((i) => !meal.items.some((item) => item.ingredientId === i.id))!
    const next = run(seed, { type: 'meal/addItem', mealId: meal.id, ingredientId: fresh.id, quantity: 50 })
    expect(next.meals.find((m) => m.id === meal.id)!.items).toHaveLength(meal.items.length + 1)
  })

  it('clamps a negative quantity to zero', () => {
    const meal = seed.meals[0]
    const next = run(seed, {
      type: 'meal/setItemQuantity', mealId: meal.id, itemId: meal.items[0].id, quantity: -25,
    })
    expect(next.meals.find((m) => m.id === meal.id)!.items[0].quantity).toBe(0)
  })

  it('duplicates a meal with fresh item ids so the copy edits independently', () => {
    const next = run(seed, { type: 'meal/duplicate', id: seed.meals[0].id })
    const copy = next.meals.at(-1)!
    expect(copy.name).toContain('copy')
    expect(copy.id).not.toBe(seed.meals[0].id)
    const originalItemIds = new Set(seed.meals[0].items.map((i) => i.id))
    expect(copy.items.every((item) => !originalItemIds.has(item.id))).toBe(true)
  })

  it('deleting a meal also removes it from every plan', () => {
    const meal = seed.meals[0]
    const next = run(seed, { type: 'meal/remove', id: meal.id })
    expect(next.meals.some((m) => m.id === meal.id)).toBe(false)
    expect(me(next).plans.every((p) => p.entries.every((e) => e.mealId !== meal.id))).toBe(true)
  })
})

describe('plan actions', () => {
  it('adds an entry with the requested servings', () => {
    const plan = me(seed).plans[0]
    const next = run(seed, {
      type: 'plan/addEntry', planId: plan.id, mealId: seed.meals[1].id, slot: 'Snack', servings: 1.5,
    })
    expect(me(next).plans[0].entries.at(-1)?.servings).toBe(1.5)
  })

  it('defaults servings to one', () => {
    const next = run(seed, { type: 'plan/addEntry', planId: me(seed).plans[0].id, mealId: seed.meals[1].id, slot: 'Snack' })
    expect(me(next).plans[0].entries.at(-1)?.servings).toBe(1)
  })

  it('moves an entry between slots', () => {
    const entry = me(seed).plans[0].entries[0]
    const next = run(seed, { type: 'plan/setEntrySlot', planId: me(seed).plans[0].id, entryId: entry.id, slot: 'Dinner' })
    expect(me(next).plans[0].entries[0].slot).toBe('Dinner')
  })

  it('picks a surviving plan as active when the active one is deleted', () => {
    const withTwo = run(seed, { type: 'plan/add', name: 'Rest day' })
    expect(me(withTwo).activePlanId).toBe(me(withTwo).plans[1].id)
    const next = run(withTwo, { type: 'plan/remove', id: me(withTwo).plans[1].id })
    expect(me(next).activePlanId).toBe(me(next).plans[0].id)
  })

  it('clears the active plan when the last one goes', () => {
    const next = run(seed, { type: 'plan/remove', id: me(seed).plans[0].id })
    expect(me(next).plans).toHaveLength(0)
    expect(me(next).activePlanId).toBeNull()
  })
})

describe('loose ingredients from the fit finder', () => {
  const oil = seed.ingredients.find((i) => i.name === 'Olive oil')!

  it('creates an Extras meal in the plan on first use', () => {
    const next = run(seed, {
      type: 'plan/addLooseIngredient', planId: me(seed).plans[0].id, ingredientId: oil.id, quantity: 2,
    })
    const extras = next.meals.find((m) => m.name === EXTRAS_NAME)!
    expect(extras).toBeTruthy()
    expect(extras.items).toHaveLength(1)
    expect(me(next).plans[0].entries.some((e) => e.mealId === extras.id)).toBe(true)
  })

  it('reuses that Extras meal on later adds rather than making another', () => {
    const almonds = seed.ingredients.find((i) => i.name === 'Almonds')!
    const next = run(
      seed,
      { type: 'plan/addLooseIngredient', planId: me(seed).plans[0].id, ingredientId: oil.id, quantity: 1 },
      { type: 'plan/addLooseIngredient', planId: me(seed).plans[0].id, ingredientId: almonds.id, quantity: 20 },
    )
    const extras = next.meals.filter((m) => m.name === EXTRAS_NAME)
    expect(extras).toHaveLength(1)
    expect(extras[0].items).toHaveLength(2)
  })

  it('tops up the same ingredient added twice', () => {
    const next = run(
      seed,
      { type: 'plan/addLooseIngredient', planId: me(seed).plans[0].id, ingredientId: oil.id, quantity: 1 },
      { type: 'plan/addLooseIngredient', planId: me(seed).plans[0].id, ingredientId: oil.id, quantity: 2 },
    )
    const extras = next.meals.find((m) => m.name === EXTRAS_NAME)!
    expect(extras.items).toHaveLength(1)
    expect(extras.items[0].quantity).toBe(3)
  })

  it('actually moves the plan total', () => {
    const ingredientsById = new Map(seed.ingredients.map((i) => [i.id, i]))
    const next = run(seed, {
      type: 'plan/addLooseIngredient', planId: me(seed).plans[0].id, ingredientId: oil.id, quantity: 2,
    })
    const extras = next.meals.find((m) => m.name === EXTRAS_NAME)!
    expect(macrosForMeal(extras, ingredientsById).fat).toBeCloseTo(27)
  })

  it('does nothing for an unknown plan', () => {
    expect(run(seed, {
      type: 'plan/addLooseIngredient', planId: 'nope', ingredientId: oil.id, quantity: 1,
    })).toBe(seed)
  })
})

describe('goal actions', () => {
  it('stores bounds as given', () => {
    const goals = { calories: atMost(2000), protein: atLeast(200), carbs: NO_GOAL, fat: atMost(60) }
    expect(me(run(seed, { type: 'goals/set', goals })).goals).toEqual(goals)
  })
})

describe('weight actions', () => {
  const at = '2026-01-05T07:30:00.000Z'

  it('adds a reading with a generated id', () => {
    const next = run(seed, { type: 'weight/add', kg: 81.2, at })
    expect(me(next).weights).toHaveLength(me(seed).weights.length + 1)
    expect(me(next).weights.at(-1)?.kg).toBe(81.2)
    expect(me(next).weights.at(-1)?.id).toBeTruthy()
  })

  it('keeps a backdated reading at the instant given, not now', () => {
    const next = run(seed, { type: 'weight/add', kg: 80, at: '2025-11-02T08:15:00.000Z' })
    expect(me(next).weights.at(-1)?.at).toBe('2025-11-02T08:15:00.000Z')
  })

  it('stores an optional note', () => {
    const next = run(seed, { type: 'weight/add', kg: 80, at, note: 'After a rest day' })
    expect(me(next).weights.at(-1)?.note).toBe('After a rest day')
  })

  it('updates and removes a reading', () => {
    const added = run(seed, { type: 'weight/add', kg: 81.2, at })
    const target = me(added).weights.at(-1)!
    const edited = run(added, { type: 'weight/update', entry: { ...target, kg: 80.4 } })
    expect(me(edited).weights.at(-1)?.kg).toBe(80.4)
    expect(me(run(edited, { type: 'weight/remove', id: target.id })).weights).toHaveLength(
      me(seed).weights.length,
    )
  })

  it('leaves the rest of the state alone', () => {
    const next = run(seed, { type: 'weight/add', kg: 81.2, at })
    expect(next.meals).toBe(seed.meals)
    expect(me(next).goals).toBe(me(seed).goals)
  })
})

describe('unit preference', () => {
  it('defaults to US units and can be switched', () => {
    expect(me(seed).units).toBe('imperial')
    expect(me(run(seed, { type: 'units/set', units: 'metric' })).units).toBe('metric')
  })
})

describe('whole-state actions', () => {
  it('replaces and resets', () => {
    const emptied: AppState = { ...seed, meals: [] }
    expect(run(seed, { type: 'state/replace', state: emptied }).meals).toHaveLength(0)
    expect(run(emptied, { type: 'state/reset' }).meals.length).toBeGreaterThan(0)
  })
})
