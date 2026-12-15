import { describe, expect, it } from 'vitest'
import { atLeast, atMost, between, NO_GOAL, type Ingredient, type Meal, type MealPlan } from '../types'
import {
  addMacros,
  caloriesFromMacros,
  energySplit,
  gramsFromSplit,
  macrosForMeal,
  macrosForPlan,
  macrosForQuantity,
  scaleMacros,
  describeGoal,
  excess,
  goalKind,
  goalScale,
  hasTarget,
  headroom,
  representativeGrams,
  shortfall,
  statusForGoal,
} from '../lib/macros'
import { listSentence } from '../lib/format'

const chicken: Ingredient = {
  id: 'chicken',
  name: 'Chicken breast',
  servingSize: 100,
  servingUnit: 'g',
  calories: 120,
  protein: 22.5,
  carbs: 0,
  fat: 2.6,
  fiber: 0,
}

const rice: Ingredient = {
  id: 'rice',
  name: 'White rice, dry',
  servingSize: 100,
  servingUnit: 'g',
  calories: 360,
  protein: 6.6,
  carbs: 79.3,
  fat: 0.6,
  fiber: 1.3,
}

const oil: Ingredient = {
  id: 'oil',
  name: 'Olive oil',
  servingSize: 1,
  servingUnit: 'tbsp',
  calories: 119,
  protein: 0,
  carbs: 0,
  fat: 13.5,
  fiber: 0,
}

const byId = new Map([chicken, rice, oil].map((i) => [i.id, i]))

describe('macrosForQuantity', () => {
  it('scales linearly off the reference serving', () => {
    const result = macrosForQuantity(chicken, 200)
    expect(result.calories).toBeCloseTo(240)
    expect(result.protein).toBeCloseTo(45)
    expect(result.fat).toBeCloseTo(5.2)
  })

  it('handles units where the serving is a single piece', () => {
    expect(macrosForQuantity(oil, 2).fat).toBeCloseTo(27)
  })

  it('scales fractional amounts down', () => {
    expect(macrosForQuantity(rice, 25).carbs).toBeCloseTo(19.825)
  })

  it('does not divide by zero when a serving size is missing', () => {
    const broken: Ingredient = { ...chicken, servingSize: 0 }
    expect(Number.isFinite(macrosForQuantity(broken, 50).calories)).toBe(true)
  })
})

describe('macrosForMeal', () => {
  const meal: Meal = {
    id: 'm1',
    name: 'Chicken and rice',
    items: [
      { id: 'a', ingredientId: 'chicken', quantity: 200 },
      { id: 'b', ingredientId: 'rice', quantity: 80 },
      { id: 'c', ingredientId: 'oil', quantity: 1 },
    ],
  }

  it('sums every line', () => {
    const totals = macrosForMeal(meal, byId)
    expect(totals.calories).toBeCloseTo(240 + 288 + 119)
    expect(totals.protein).toBeCloseTo(45 + 5.28)
    expect(totals.carbs).toBeCloseTo(63.44)
    expect(totals.fat).toBeCloseTo(5.2 + 0.48 + 13.5)
  })

  it('ignores lines whose ingredient has been deleted', () => {
    const orphaned: Meal = { ...meal, items: [...meal.items, { id: 'd', ingredientId: 'gone', quantity: 100 }] }
    expect(macrosForMeal(orphaned, byId).calories).toBeCloseTo(macrosForMeal(meal, byId).calories)
  })

  it('is zero for an empty meal', () => {
    expect(macrosForMeal({ id: 'x', name: 'Empty', items: [] }, byId).calories).toBe(0)
  })
})

describe('macrosForPlan', () => {
  const meal: Meal = {
    id: 'm1',
    name: 'Chicken',
    items: [{ id: 'a', ingredientId: 'chicken', quantity: 100 }],
  }
  const mealsById = new Map([[meal.id, meal]])

  it('applies the servings multiplier on each entry', () => {
    const plan: MealPlan = {
      id: 'p1',
      name: 'Day',
      entries: [
        { id: 'e1', mealId: 'm1', slot: 'Lunch', servings: 2 },
        { id: 'e2', mealId: 'm1', slot: 'Dinner', servings: 0.5 },
      ],
    }
    expect(macrosForPlan(plan, mealsById, byId).protein).toBeCloseTo(22.5 * 2.5)
  })

  it('skips entries pointing at a deleted meal', () => {
    const plan: MealPlan = {
      id: 'p1',
      name: 'Day',
      entries: [{ id: 'e1', mealId: 'missing', slot: 'Lunch', servings: 1 }],
    }
    expect(macrosForPlan(plan, mealsById, byId).calories).toBe(0)
  })
})

describe('arithmetic helpers', () => {
  it('adds and scales every field including fiber', () => {
    const a = { calories: 100, protein: 10, carbs: 5, fat: 2, fiber: 1 }
    expect(addMacros(a, a)).toEqual({ calories: 200, protein: 20, carbs: 10, fat: 4, fiber: 2 })
    expect(scaleMacros(a, 0.5)).toEqual({ calories: 50, protein: 5, carbs: 2.5, fat: 1, fiber: 0.5 })
  })

  it('derives calories with the 4/4/9 rule', () => {
    expect(caloriesFromMacros({ protein: 30, carbs: 40, fat: 10 })).toBe(370)
  })
})

describe('goalKind', () => {
  it('reads the shape off the bounds present', () => {
    expect(goalKind(atMost(2400))).toBe('max')
    expect(goalKind(atLeast(180))).toBe('min')
    expect(goalKind(between(60, 80))).toBe('range')
    expect(goalKind(NO_GOAL)).toBe('none')
  })

  it('knows when a macro is untargeted', () => {
    expect(hasTarget(NO_GOAL)).toBe(false)
    expect(hasTarget(atLeast(0))).toBe(true)
  })
})

describe('statusForGoal', () => {
  it('treats a ceiling as room to spend, not a target to hit', () => {
    expect(statusForGoal(1800, atMost(2400))).toBe('met')
    expect(statusForGoal(2400, atMost(2400))).toBe('met')
    expect(statusForGoal(2500, atMost(2400))).toBe('over')
  })

  it('treats a floor as something to clear, with no upper limit', () => {
    expect(statusForGoal(120, atLeast(180))).toBe('short')
    expect(statusForGoal(180, atLeast(180))).toBe('met')
    expect(statusForGoal(260, atLeast(180))).toBe('met')
  })

  it('judges a range at both ends', () => {
    expect(statusForGoal(50, between(60, 80))).toBe('short')
    expect(statusForGoal(70, between(60, 80))).toBe('met')
    expect(statusForGoal(95, between(60, 80))).toBe('over')
  })

  it('judges nothing when no bound is set', () => {
    expect(statusForGoal(9999, NO_GOAL)).toBe('untracked')
  })

  it('does not flip on a rounding artefact at the bound', () => {
    expect(statusForGoal(179.7, atLeast(180))).toBe('met')
    expect(statusForGoal(2400.3, atMost(2400))).toBe('met')
  })
})

describe('shortfall, headroom and excess', () => {
  it('reports what a floor still needs', () => {
    expect(shortfall(160, atLeast(180))).toBe(20)
    expect(shortfall(200, atLeast(180))).toBe(0)
    expect(shortfall(100, atMost(2400))).toBe(0)
    expect(shortfall(100, NO_GOAL)).toBe(0)
  })

  it('reports room under a ceiling, and none where there is no ceiling', () => {
    expect(headroom(2000, atMost(2400))).toBe(400)
    expect(headroom(2500, atMost(2400))).toBe(-100)
    expect(headroom(2000, atLeast(180))).toBe(Number.POSITIVE_INFINITY)
    expect(headroom(2000, NO_GOAL)).toBe(Number.POSITIVE_INFINITY)
  })

  it('reports how far past a ceiling a value sits', () => {
    expect(excess(2500, atMost(2400))).toBe(100)
    expect(excess(2300, atMost(2400))).toBe(0)
    expect(excess(2300, NO_GOAL)).toBe(0)
  })
})

describe('goalScale and representativeGrams', () => {
  it('scales a meter against the ceiling when there is one', () => {
    expect(goalScale(atMost(2400))).toBe(2400)
    expect(goalScale(between(60, 80))).toBe(80)
    expect(goalScale(atLeast(180))).toBe(180)
    expect(goalScale(NO_GOAL)).toBeNull()
  })

  it('prefers the floor as the representative figure', () => {
    expect(representativeGrams(atLeast(180))).toBe(180)
    expect(representativeGrams(between(60, 80))).toBe(60)
    expect(representativeGrams(atMost(2400))).toBe(2400)
    expect(representativeGrams(NO_GOAL)).toBeNull()
  })
})

describe('describeGoal', () => {
  it('reads a bound back as the phrase it was set with', () => {
    expect(describeGoal(atMost(2400), 'cal')).toBe('at most 2,400 cal')
    expect(describeGoal(atLeast(180), 'g')).toBe('at least 180 g')
    expect(describeGoal(between(60, 80), 'g')).toBe('60–80 g')
    expect(describeGoal(NO_GOAL, 'g')).toBe('no target')
  })
})

describe('energySplit and gramsFromSplit', () => {
  it('splits energy into shares that sum to 100', () => {
    const split = energySplit({ protein: 150, carbs: 200, fat: 60 })
    expect(split.protein + split.carbs + split.fat).toBeCloseTo(100)
    expect(split.protein).toBeCloseTo((600 / 1940) * 100)
  })

  it('returns zeros rather than NaN with no food', () => {
    expect(energySplit({ protein: 0, carbs: 0, fat: 0 })).toEqual({ protein: 0, carbs: 0, fat: 0 })
  })

  it('round-trips a split back into grams that spend the calorie budget', () => {
    const grams = gramsFromSplit(2000, { protein: 30, carbs: 40, fat: 30 })
    expect(grams).toEqual({ protein: 150, carbs: 200, fat: 67 })
    expect(caloriesFromMacros(grams)).toBeCloseTo(2003, 0)
  })
})

describe('listSentence', () => {
  it('reads as prose for any length', () => {
    expect(listSentence([])).toBe('')
    expect(listSentence(['calories'])).toBe('calories')
    expect(listSentence(['calories', 'protein'])).toBe('calories and protein')
    expect(listSentence(['calories', 'protein', 'carbs', 'fat'])).toBe('calories, protein, carbs and fat')
  })
})
