import { describe, expect, it } from 'vitest'
import { atLeast, atMost, between, NO_GOAL, type Goals, type Ingredient, type Macros, type Meal } from '../types'
import { budgetFor, hasWorkLeft, rankIngredients, rankMeals } from '../lib/fit'
import { macrosForQuantity } from '../lib/macros'
import { sharePercent, plural } from '../lib/format'

/** Calories capped, protein floored, carbs deliberately untargeted. */
const goals: Goals = {
  calories: atMost(2400),
  protein: atLeast(180),
  carbs: NO_GOAL,
  fat: atMost(80),
}

const none: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }

const whey: Ingredient = {
  id: 'whey', name: 'Whey', servingSize: 1, servingUnit: 'scoop',
  calories: 120, protein: 24, carbs: 3, fat: 1.5, fiber: 0,
}
const rice: Ingredient = {
  id: 'rice', name: 'Rice', servingSize: 100, servingUnit: 'g',
  calories: 360, protein: 6.6, carbs: 79.3, fat: 0.6, fiber: 1.3,
}
const oil: Ingredient = {
  id: 'oil', name: 'Olive oil', servingSize: 1, servingUnit: 'tbsp',
  calories: 119, protein: 0, carbs: 0, fat: 13.5, fiber: 0,
}
const water: Ingredient = {
  id: 'water', name: 'Water', servingSize: 100, servingUnit: 'ml',
  calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0,
}
const pantry = [whey, rice, oil, water]

describe('budgetFor', () => {
  it('turns floors into work and ceilings into room', () => {
    const budget = budgetFor(goals, { ...none, calories: 2000, protein: 160, carbs: 220, fat: 60 })
    expect(budget.need.protein).toBe(20)
    expect(budget.room.calories).toBe(400)
    expect(budget.room.fat).toBe(20)
  })

  it('never asks for an untargeted macro', () => {
    const budget = budgetFor(goals, { ...none, carbs: 0 })
    expect(budget.need.carbs).toBe(0)
    expect(budget.room.carbs).toBe(Number.POSITIVE_INFINITY)
  })

  it('does not treat a ceiling as something to fill', () => {
    // Calories and fat are ceilings only, so they are never a shortfall.
    const budget = budgetFor(goals, none)
    expect(budget.need.fat).toBe(0)
    expect(hasWorkLeft(budget)).toBe(true) // the protein floor is still open
  })

  it('reports no work left once every floor is cleared', () => {
    const budget = budgetFor(goals, { ...none, protein: 200, calories: 1000 })
    expect(hasWorkLeft(budget)).toBe(false)
  })

  it('counts a range floor as work and its ceiling as room', () => {
    const ranged: Goals = { ...goals, fat: between(60, 80) }
    const budget = budgetFor(ranged, { ...none, fat: 50 })
    expect(budget.need.fat).toBe(10)
    expect(budget.room.fat).toBe(30)
  })
})

describe('rankIngredients', () => {
  it('leads with the macro whose floor is still open', () => {
    const budget = budgetFor(goals, { ...none, protein: 130, calories: 1500, fat: 40 })
    expect(rankIngredients(pantry, budget)[0].item.id).toBe('whey')
  })

  it('returns nothing when no floor is open, however much room is left', () => {
    const budget = budgetFor(goals, { ...none, protein: 200, calories: 500 })
    expect(rankIngredients(pantry, budget)).toEqual([])
  })

  it('never suggests a macro-free ingredient', () => {
    const budget = budgetFor(goals, { ...none, protein: 100 })
    expect(rankIngredients(pantry, budget).some((r) => r.item.id === 'water')).toBe(false)
  })

  it('trims the portion so it fits under the calorie ceiling', () => {
    // 300 cal of room, 50 g of protein wanted: whey would take ~2 scoops
    // (240 cal) but the ceiling allows at most 2.5, so it is not the binding
    // constraint here — tighten the room and it becomes one.
    const budget = budgetFor(goals, { ...none, protein: 130, calories: 2280, fat: 40 })
    expect(budget.room.calories).toBe(120)
    const fit = rankIngredients(pantry, budget).find((r) => r.item.id === 'whey')!
    expect(fit.macros.calories).toBeLessThanOrEqual(120)
    expect(fit.limitedBy).toBe('calories')
  })

  it('trims the portion so it fits under a macro ceiling', () => {
    // Only 5 g of fat left: an oil suggestion must stay inside it.
    const budget = budgetFor(goals, { ...none, protein: 150, calories: 1000, fat: 75 })
    for (const fit of rankIngredients(pantry, budget)) {
      expect(fit.macros.fat).toBeLessThanOrEqual(5)
    }
  })

  it('drops an ingredient that cannot fit in the remaining room at all', () => {
    // No calories left, so nothing with energy can be added.
    const budget = budgetFor(goals, { ...none, protein: 100, calories: 2400 })
    expect(rankIngredients(pantry, budget)).toEqual([])
  })

  it('does not flag a cap when the fit, not a ceiling, set the portion', () => {
    const budget = budgetFor(goals, { ...none, protein: 170, calories: 800, fat: 20 })
    const fit = rankIngredients(pantry, budget).find((r) => r.item.id === 'whey')!
    expect(fit.limitedBy).toBeNull()
  })

  it('ignores an untargeted macro rather than chasing it', () => {
    // Carbs have no bound, so a pure carb source should not outrank protein
    // when only the protein floor is open.
    const budget = budgetFor(goals, { ...none, protein: 140, calories: 1200, fat: 30 })
    const ranked = rankIngredients(pantry, budget)
    expect(ranked[0].item.id).toBe('whey')
    const riceFit = ranked.find((r) => r.item.id === 'rice')
    if (riceFit) expect(riceFit.closes).toBeLessThan(ranked[0].closes)
  })

  it('keeps portions to something you would actually weigh out', () => {
    const loose: Goals = { calories: NO_GOAL, protein: atLeast(400), carbs: atLeast(900), fat: atLeast(300) }
    const budget = budgetFor(loose, none)
    for (const fit of rankIngredients(pantry, budget)) {
      const cap = fit.item.servingUnit === 'g' || fit.item.servingUnit === 'ml' ? 500 : 6
      expect(fit.quantity).toBeLessThanOrEqual(cap)
      expect(fit.quantity).toBeGreaterThan(0)
    }
  })

  it('scores between 0 and 100 and sorts best first', () => {
    const budget = budgetFor({ ...goals, carbs: atLeast(250) }, { ...none, protein: 140, carbs: 190, calories: 1200 })
    const results = rankIngredients(pantry, budget)
    expect(results.length).toBeGreaterThan(0)
    for (const fit of results) {
      expect(fit.closes).toBeGreaterThan(0)
      expect(fit.closes).toBeLessThanOrEqual(100)
    }
    expect([...results].sort((a, b) => b.closes - a.closes).map((r) => r.item.id)).toEqual(
      results.map((r) => r.item.id),
    )
  })

  it('honours the result limit', () => {
    const budget = budgetFor({ ...goals, carbs: atLeast(250) }, { ...none, protein: 140, carbs: 190 })
    expect(rankIngredients(pantry, budget, 2)).toHaveLength(2)
  })

  it('delivers roughly the protein the floor was short of', () => {
    const budget = budgetFor(goals, { ...none, protein: 132, calories: 1000, fat: 30 })
    const fit = rankIngredients(pantry, budget)[0]
    const delivered = macrosForQuantity(fit.item, fit.quantity)
    expect(delivered.protein).toBeGreaterThan(36)
    expect(delivered.protein).toBeLessThanOrEqual(48)
  })
})

describe('rankMeals', () => {
  const ingredientsById = new Map(pantry.map((i) => [i.id, i]))
  const shake: Meal = { id: 'm-shake', name: 'Shake', items: [{ id: 'a', ingredientId: 'whey', quantity: 1 }] }
  const bowl: Meal = {
    id: 'm-bowl',
    name: 'Rice bowl',
    items: [
      { id: 'b', ingredientId: 'rice', quantity: 200 },
      { id: 'c', ingredientId: 'oil', quantity: 2 },
    ],
  }
  const empty: Meal = { id: 'm-empty', name: 'Nothing', items: [] }

  it('picks the meal shaped like the open floor', () => {
    const budget = budgetFor(goals, { ...none, protein: 156, calories: 1200, fat: 30 })
    expect(rankMeals([shake, bowl], ingredientsById, budget)[0].item.id).toBe('m-shake')
  })

  it('scales a meal up when the floor needs more than one serving', () => {
    const budget = budgetFor(goals, { ...none, protein: 132, calories: 800, fat: 20 })
    const fit = rankMeals([shake], ingredientsById, budget)[0]
    expect(fit.quantity).toBe(2)
    expect(fit.macros.protein).toBeCloseTo(48)
  })

  it('only offers servings that fit the remaining room', () => {
    // 150 cal left: a 120 cal shake fits once, never twice.
    const budget = budgetFor(goals, { ...none, protein: 140, calories: 2250, fat: 20 })
    const fit = rankMeals([shake], ingredientsById, budget)[0]
    expect(fit.quantity).toBe(1)
    expect(fit.limitedBy).toBe('calories')
  })

  it('drops a meal that does not fit even at half a serving', () => {
    const budget = budgetFor(goals, { ...none, protein: 100, calories: 2390 })
    expect(rankMeals([shake, bowl], ingredientsById, budget)).toEqual([])
  })

  it('skips meals with nothing in them', () => {
    const budget = budgetFor(goals, { ...none, protein: 156, calories: 1000 })
    expect(rankMeals([empty, shake], ingredientsById, budget).every((r) => r.item.id !== 'm-empty')).toBe(true)
  })

  it('returns nothing when every floor is already cleared', () => {
    const budget = budgetFor(goals, { ...none, protein: 200 })
    expect(rankMeals([shake], ingredientsById, budget)).toEqual([])
  })
})

describe('sharePercent', () => {
  it('keeps a defining figure exact and drops only trailing zeros', () => {
    // The gentlest gain is 0.125% of bodyweight. At a fixed two places it
    // prints as 0.13%, which is a different number — and unlike the rate or
    // the calories beside it, this one is not an estimate.
    expect(sharePercent(0.125)).toBe('0.125%')
    expect(sharePercent(0.25)).toBe('0.25%')
    expect(sharePercent(0.5)).toBe('0.5%')
    expect(sharePercent(1)).toBe('1%')
  })
})

describe('plural', () => {
  it('keeps a count of one singular', () => {
    expect(plural(1, 'weigh-in')).toBe('1 weigh-in')
    expect(plural(0, 'weigh-in')).toBe('0 weigh-ins')
    expect(plural(2, 'weigh-in')).toBe('2 weigh-ins')
  })

  it('takes an irregular plural', () => {
    expect(plural(1, 'entry', 'entries')).toBe('1 entry')
    expect(plural(3, 'entry', 'entries')).toBe('3 entries')
  })
})
