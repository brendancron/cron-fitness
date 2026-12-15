import {
  EMPTY_MACROS,
  type MacroGoal,
  type Ingredient,
  type MacroKey,
  type Macros,
  type Meal,
  type MealPlan,
} from '../types'

export const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 } as const

/** Energy implied by the macro grams, used to sanity-check hand-entered labels. */
export function caloriesFromMacros(m: Pick<Macros, 'protein' | 'carbs' | 'fat'>): number {
  return m.protein * KCAL_PER_GRAM.protein + m.carbs * KCAL_PER_GRAM.carbs + m.fat * KCAL_PER_GRAM.fat
}

export function addMacros(a: Macros, b: Macros): Macros {
  return {
    calories: a.calories + b.calories,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
    fiber: a.fiber + b.fiber,
  }
}

export function scaleMacros(m: Macros, factor: number): Macros {
  return {
    calories: m.calories * factor,
    protein: m.protein * factor,
    carbs: m.carbs * factor,
    fat: m.fat * factor,
    fiber: m.fiber * factor,
  }
}

export function sumMacros(list: Macros[]): Macros {
  return list.reduce(addMacros, EMPTY_MACROS)
}

/** Macros for `quantity` units of an ingredient, scaled off its reference serving. */
export function macrosForQuantity(ingredient: Ingredient, quantity: number): Macros {
  const size = ingredient.servingSize || 1
  return scaleMacros(ingredient, quantity / size)
}

export function macrosForMeal(meal: Meal, byId: Map<string, Ingredient>): Macros {
  return sumMacros(
    meal.items.map((item) => {
      const ingredient = byId.get(item.ingredientId)
      return ingredient ? macrosForQuantity(ingredient, item.quantity) : EMPTY_MACROS
    }),
  )
}

export function macrosForPlan(
  plan: MealPlan,
  mealsById: Map<string, Meal>,
  ingredientsById: Map<string, Ingredient>,
): Macros {
  return sumMacros(
    plan.entries.map((entry) => {
      const meal = mealsById.get(entry.mealId)
      return meal ? scaleMacros(macrosForMeal(meal, ingredientsById), entry.servings) : EMPTY_MACROS
    }),
  )
}

export type GoalKind = 'none' | 'min' | 'max' | 'range'

export function goalKind(goal: MacroGoal): GoalKind {
  if (goal.min !== null && goal.max !== null) return 'range'
  if (goal.min !== null) return 'min'
  if (goal.max !== null) return 'max'
  return 'none'
}

export function hasTarget(goal: MacroGoal): boolean {
  return goalKind(goal) !== 'none'
}

/**
 * untracked — no bound set, so nothing to judge.
 * short     — below a floor.
 * met       — inside every bound that exists.
 * over      — above a ceiling.
 */
export type GoalStatus = 'untracked' | 'short' | 'met' | 'over'

/**
 * Half a unit of slack, so a value that displays as exactly the bound is never
 * labeled as missing it by a rounding artefact.
 */
const EPSILON = 0.5

export function statusForGoal(value: number, goal: MacroGoal): GoalStatus {
  if (!hasTarget(goal)) return 'untracked'
  if (goal.max !== null && value > goal.max + EPSILON) return 'over'
  if (goal.min !== null && value < goal.min - EPSILON) return 'short'
  return 'met'
}

/** Reads a bound back as the phrase it was set with. */
export function describeGoal(goal: MacroGoal, unit: string): string {
  switch (goalKind(goal)) {
    case 'range':
      return `${goal.min!.toLocaleString()}–${goal.max!.toLocaleString()} ${unit}`
    case 'min':
      return `at least ${goal.min!.toLocaleString()} ${unit}`
    case 'max':
      return `at most ${goal.max!.toLocaleString()} ${unit}`
    default:
      return 'no target'
  }
}

/** Grams still needed to reach a floor; zero when there is no floor or it is met. */
export function shortfall(value: number, goal: MacroGoal): number {
  if (goal.min === null) return 0
  return Math.max(0, goal.min - value)
}

/** Grams still available under a ceiling; Infinity when there is no ceiling. */
export function headroom(value: number, goal: MacroGoal): number {
  if (goal.max === null) return Number.POSITIVE_INFINITY
  return goal.max - value
}

/** How far past a ceiling the value sits; zero when inside it. */
export function excess(value: number, goal: MacroGoal): number {
  if (goal.max === null) return 0
  return Math.max(0, value - goal.max)
}

/**
 * The figure a meter scales against: the ceiling when there is one, otherwise
 * the floor. Null when the macro is untargeted and so has no scale.
 */
export function goalScale(goal: MacroGoal): number | null {
  if (goal.max !== null) return goal.max
  if (goal.min !== null) return goal.min
  return null
}

/** The single number that best represents a bound, for splits and estimates. */
export function representativeGrams(goal: MacroGoal): number | null {
  if (goal.min !== null) return goal.min
  if (goal.max !== null) return goal.max
  return null
}

/** Share of total energy coming from each macro, as percentages that sum to ~100. */
export function energySplit(m: Pick<Macros, 'protein' | 'carbs' | 'fat'>) {
  const p = m.protein * KCAL_PER_GRAM.protein
  const c = m.carbs * KCAL_PER_GRAM.carbs
  const f = m.fat * KCAL_PER_GRAM.fat
  const total = p + c + f
  if (total <= 0) return { protein: 0, carbs: 0, fat: 0 }
  return {
    protein: (p / total) * 100,
    carbs: (c / total) * 100,
    fat: (f / total) * 100,
  }
}

/** Grams for a calorie target split by percentage of energy. */
export function gramsFromSplit(calories: number, split: { protein: number; carbs: number; fat: number }) {
  return {
    protein: Math.round((calories * (split.protein / 100)) / KCAL_PER_GRAM.protein),
    carbs: Math.round((calories * (split.carbs / 100)) / KCAL_PER_GRAM.carbs),
    fat: Math.round((calories * (split.fat / 100)) / KCAL_PER_GRAM.fat),
  }
}

export const MACRO_KEYS: MacroKey[] = ['calories', 'protein', 'carbs', 'fat']

/** Protein, carbs and fat only — the axes a portion is fitted against. */
export const GRAM_KEYS = ['protein', 'carbs', 'fat'] as const

export const MACRO_LABELS: Record<MacroKey, string> = {
  calories: 'Calories',
  protein: 'Protein',
  carbs: 'Carbs',
  fat: 'Fat',
}

/** Adjectival form, for phrases like "the calorie ceiling". */
export const MACRO_ADJECTIVES: Record<MacroKey, string> = {
  calories: 'calorie',
  protein: 'protein',
  carbs: 'carb',
  fat: 'fat',
}

export const MACRO_UNITS: Record<MacroKey, string> = {
  calories: 'cal',
  protein: 'g',
  carbs: 'g',
  fat: 'g',
}
