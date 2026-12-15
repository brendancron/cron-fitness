import type { Goals, Ingredient, Macros, Meal } from '../types'
import { macrosForMeal, macrosForQuantity, headroom, shortfall, goalScale } from './macros'

/** Grams still needed on each axis to reach its floor. Never negative. */
export interface Gap {
  protein: number
  carbs: number
  fat: number
}

type Axis = keyof Gap
const AXES: Axis[] = ['protein', 'carbs', 'fat']

/**
 * What the day still has to do. Floors are things to *reach*; ceilings are
 * things to *stay under*. A macro with neither is left out of both.
 */
export interface Budget {
  /** Shortfall against each floor. */
  need: Gap
  /** Room left under each ceiling, Infinity where none is set. */
  room: { protein: number; carbs: number; fat: number; calories: number }
  /** Goal-relative weighting for each axis. */
  scale: Record<Axis, number>
}

export function budgetFor(goals: Goals, totals: Macros): Budget {
  return {
    need: {
      protein: shortfall(totals.protein, goals.protein),
      carbs: shortfall(totals.carbs, goals.carbs),
      fat: shortfall(totals.fat, goals.fat),
    },
    room: {
      protein: headroom(totals.protein, goals.protein),
      carbs: headroom(totals.carbs, goals.carbs),
      fat: headroom(totals.fat, goals.fat),
      calories: headroom(totals.calories, goals.calories),
    },
    // Each axis is measured against its own bound, so a 20 g fat shortfall is
    // not swamped by the larger carb numbers.
    scale: {
      protein: Math.max(1, goalScale(goals.protein) ?? 150),
      carbs: Math.max(1, goalScale(goals.carbs) ?? 250),
      fat: Math.max(1, goalScale(goals.fat) ?? 70),
    },
  }
}

function distance(gap: Gap, scale: Record<Axis, number>): number {
  return Math.hypot(...AXES.map((a) => gap[a] / scale[a]))
}

export function hasWorkLeft(budget: Budget): boolean {
  return AXES.some((a) => budget.need[a] > 0.5)
}

/** Upper bound on a single portion, so the fit never suggests a pound of oats. */
function portionCeiling(ingredient: Ingredient): number {
  switch (ingredient.servingUnit) {
    case 'g':
    case 'ml':
      return 500
    case 'oz':
    case 'fl oz':
      return 16
    case 'cup':
      return 4
    case 'tbsp':
    case 'tsp':
      return 6
    default:
      // piece, slice, scoop, unit — countable things.
      return 6
  }
}

/** Increments you can actually measure out, by unit. */
function portionStep(ingredient: Ingredient): number {
  switch (ingredient.servingUnit) {
    case 'g':
    case 'ml':
      return 5
    case 'cup':
      return 0.25
    default:
      // Half an ounce, spoon, scoop, slice or packet.
      return 0.5
  }
}

function roundPortion(ingredient: Ingredient, quantity: number): number {
  const step = portionStep(ingredient)
  return Math.round(quantity / step) * step
}

function roundPortionDown(ingredient: Ingredient, quantity: number): number {
  const step = portionStep(ingredient)
  return Math.floor(quantity / step) * step
}

/**
 * Least-squares portion: the quantity that moves the shortfall closest to zero
 * across every axis at once. Closed-form minimiser of ||q·a − need||² in
 * goal-normalized space.
 */
function bestQuantity(perUnit: Macros, need: Gap, scale: Record<Axis, number>): number {
  let numerator = 0
  let denominator = 0
  for (const axis of AXES) {
    const a = perUnit[axis] / scale[axis]
    numerator += a * (need[axis] / scale[axis])
    denominator += a * a
  }
  if (denominator <= 0) return 0
  return numerator / denominator
}

/** The largest portion that still fits under every ceiling. */
function ceilingLimit(perUnit: Macros, room: Budget['room']): { limit: number; by: keyof Budget['room'] | null } {
  let limit = Number.POSITIVE_INFINITY
  let by: keyof Budget['room'] | null = null
  for (const key of ['calories', 'protein', 'carbs', 'fat'] as const) {
    const per = perUnit[key]
    if (per <= 0 || room[key] === Number.POSITIVE_INFINITY) continue
    const allowed = room[key] / per
    if (allowed < limit) {
      limit = allowed
      by = key
    }
  }
  return { limit, by }
}

export interface FitResult<T> {
  item: T
  /** Suggested amount: units of the ingredient, or servings of the meal. */
  quantity: number
  macros: Macros
  /** Share of the remaining shortfall this portion closes, 0-100. */
  closes: number
  /** The shortfall left afterwards. */
  after: Gap
  /** Set when a ceiling, not the fit, decided the portion. */
  limitedBy: keyof Budget['room'] | null
}

function evaluate<T>(
  item: T,
  quantity: number,
  macros: Macros,
  budget: Budget,
  limitedBy: keyof Budget['room'] | null,
): FitResult<T> {
  const after: Gap = {
    protein: Math.max(0, budget.need.protein - macros.protein),
    carbs: Math.max(0, budget.need.carbs - macros.carbs),
    fat: Math.max(0, budget.need.fat - macros.fat),
  }
  const before = distance(budget.need, budget.scale)
  const closes = before > 0 ? Math.max(0, ((before - distance(after, budget.scale)) / before) * 100) : 0
  return { item, quantity, macros, closes, after, limitedBy }
}

/**
 * Ranks the pantry by how well one sensible portion closes what the floors
 * still need, without breaking any ceiling. This is the "work backwards" view:
 * set the bounds first, then let the numbers say what to put on the plate.
 */
export function rankIngredients(
  ingredients: Ingredient[],
  budget: Budget,
  limit = 8,
): FitResult<Ingredient>[] {
  if (!hasWorkLeft(budget)) return []

  return ingredients
    .map((ingredient) => {
      const perUnit = macrosForQuantity(ingredient, 1)
      const wanted = bestQuantity(perUnit, budget.need, budget.scale)
      if (wanted <= 0) return null

      const { limit: allowed, by } = ceilingLimit(perUnit, budget.room)
      const capped = Math.max(0, Math.min(wanted, allowed, portionCeiling(ingredient)))

      // Round to a weighable amount, but never let rounding push the portion
      // back over a ceiling — step down to the next increment instead.
      const nearest = roundPortion(ingredient, capped)
      const quantity = nearest <= allowed ? nearest : roundPortionDown(ingredient, allowed)
      if (quantity <= 0) return null

      // Only credit the ceiling with the limit when it actually bit.
      const limitedBy = allowed < wanted && allowed < portionCeiling(ingredient) ? by : null
      return evaluate(ingredient, quantity, macrosForQuantity(ingredient, quantity), budget, limitedBy)
    })
    .filter((r): r is FitResult<Ingredient> => r !== null && r.closes > 1)
    .sort((a, b) => b.closes - a.closes)
    .slice(0, limit)
}

const MEAL_SERVINGS = [0.5, 1, 1.5, 2] as const

/** The same ranking over whole meals, at half- to double-servings. */
export function rankMeals(
  meals: Meal[],
  ingredientsById: Map<string, Ingredient>,
  budget: Budget,
  limit = 5,
): FitResult<Meal>[] {
  if (!hasWorkLeft(budget)) return []

  return meals
    .map((meal) => {
      const base = macrosForMeal(meal, ingredientsById)
      if (base.calories <= 0) return null

      const { limit: allowed, by } = ceilingLimit(base, budget.room)
      const options = MEAL_SERVINGS.filter((servings) => servings <= allowed)
      if (options.length === 0) return null

      const scored = options.map((servings) =>
        evaluate(
          meal,
          servings,
          {
            calories: base.calories * servings,
            protein: base.protein * servings,
            carbs: base.carbs * servings,
            fat: base.fat * servings,
            fiber: base.fiber * servings,
          },
          budget,
          options.length < MEAL_SERVINGS.length ? by : null,
        ),
      )
      return scored.reduce((best, c) => (c.closes > best.closes ? c : best))
    })
    .filter((r): r is FitResult<Meal> => r !== null && r.closes > 1)
    .sort((a, b) => b.closes - a.closes)
    .slice(0, limit)
}
