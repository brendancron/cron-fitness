/** Grams of each macronutrient, plus energy in cal. */
export interface Macros {
  calories: number
  protein: number
  carbs: number
  fat: number
  fiber: number
}

export const EMPTY_MACROS: Macros = {
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  fiber: 0,
}

export type MacroKey = 'calories' | 'protein' | 'carbs' | 'fat'

export type Unit =
  | 'oz'
  | 'fl oz'
  | 'cup'
  | 'tbsp'
  | 'tsp'
  | 'piece'
  | 'slice'
  | 'scoop'
  /** A packet, bar, sachet, pouch — anything that comes as one countable item. */
  | 'unit'
  | 'g'
  | 'ml'

export const UNITS: Unit[] = ['oz', 'fl oz', 'cup', 'tbsp', 'tsp', 'piece', 'slice', 'scoop', 'unit', 'g', 'ml']

/**
 * A food item. Macros describe exactly `servingSize` of `servingUnit`
 * (e.g. 4 oz of chicken breast), and scale linearly from there.
 */
export interface Ingredient extends Macros {
  id: string
  name: string
  brand?: string
  servingSize: number
  servingUnit: Unit
}

/** One ingredient inside a meal, in that ingredient's own unit. */
export interface MealItem {
  id: string
  ingredientId: string
  quantity: number
}

export interface Meal {
  id: string
  name: string
  notes?: string
  items: MealItem[]
}

export const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const
export type Slot = (typeof SLOTS)[number]

/** One meal placed into a plan, optionally scaled. */
export interface PlanEntry {
  id: string
  mealId: string
  slot: Slot
  servings: number
}

export interface MealPlan {
  id: string
  name: string
  entries: PlanEntry[]
}

/**
 * A bound on one macro, rather than a single figure to hit. Either end may be
 * absent: a floor alone ("protein at least 180 g"), a ceiling alone ("calories
 * at most 2,400"), both ends, or neither — which means the macro is tracked but
 * untargeted, and nothing is measured against it.
 */
export interface MacroGoal {
  min: number | null
  max: number | null
}

export type Goals = Record<MacroKey, MacroGoal>

export const NO_GOAL: MacroGoal = { min: null, max: null }

export function atLeast(min: number): MacroGoal {
  return { min, max: null }
}

export function atMost(max: number): MacroGoal {
  return { min: null, max }
}

export function between(min: number, max: number): MacroGoal {
  return { min, max }
}

/**
 * One weigh-in. Mass is always stored in kilograms; `at` is a full ISO instant
 * so a backdated entry keeps the time of day it was actually taken.
 */
export interface WeightEntry {
  id: string
  /** Kilograms — the canonical unit, converted only for display. */
  kg: number
  at: string
  note?: string
}

export type UnitSystem = 'metric' | 'imperial'

export interface AppState {
  goals: Goals
  ingredients: Ingredient[]
  meals: Meal[]
  plans: MealPlan[]
  activePlanId: string | null
  weights: WeightEntry[]
  /** Display preference for bodyweight and height; storage stays metric. */
  units: UnitSystem
}
