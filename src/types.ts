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

/**
 * Mifflin-St Jeor was only fitted to male and female; `unspecified` is handled
 * as the midpoint of the two. See SEX_OFFSET in lib/tdee.
 */
export type Sex = 'male' | 'female' | 'unspecified'

/**
 * The stable facts about a person that the estimators need. Date of birth
 * rather than age, so the figure stays right without anyone editing it.
 */
export interface Body {
  sex: Sex
  /** ISO calendar date, `YYYY-MM-DD`. Null until given. */
  dob: string | null
  /** Centimeters — canonical, converted only for display. */
  heightCm: number | null
}

export const EMPTY_BODY: Body = { sex: 'unspecified', dob: null, heightCm: null }

/**
 * What someone is here to do. Recorded per profile and shown back to them, but
 * nothing branches on it yet — the tools these unlock come later.
 */
export type FitnessFocus =
  | 'lose-fat'
  | 'gain-muscle'
  | 'gain-strength'
  | 'improve-endurance'
  | 'get-in-shape'
  | 'maintain'

export const FITNESS_FOCUSES: FitnessFocus[] = [
  'lose-fat',
  'gain-muscle',
  'gain-strength',
  'improve-endurance',
  'get-in-shape',
  'maintain',
]

/** Pickable profile colors. Named so a save never carries a raw hex. */
export type ProfileColor = 'rose' | 'amber' | 'green' | 'teal' | 'blue' | 'violet'

export const PROFILE_COLORS: ProfileColor[] = ['rose', 'amber', 'green', 'teal', 'blue', 'violet']

/**
 * One person sharing the browser. There are no accounts and no passwords —
 * a profile is a partition of the data, not a security boundary.
 *
 * Everything personal lives here. Ingredients and meals stay on AppState,
 * because a shared pantry is the point: one person entering a food makes it
 * available to everyone.
 */
export type GoalDirection = 'lose' | 'gain' | 'maintain'

/** How hard a goal pushes. `medium` is the one suggested. */
export type Pace = 'mild' | 'medium' | 'aggressive'

export interface WeightGoal {
  direction: GoalDirection
  /** Kilograms. Null for an open-ended rate goal with no destination. */
  targetKg: number | null
  /**
   * How hard to push, as a named share of bodyweight rather than a fixed
   * number of kilos. Stored this way so the rate follows the body down: a
   * pound a week asks more of a lighter person every week it continues.
   * Null when a date was pinned instead.
   */
  pace: Pace | null
  /** ISO date to arrive by, pinned instead of a rate. */
  byDate: string | null
  /** Half-width of the band a maintain goal holds, in kg. */
  toleranceKg: number
  /** Weight when the goal was set, so progress has an origin. */
  startKg: number | null
  startedAt: string
}

export interface Profile {
  id: string
  name: string
  color: ProfileColor
  body: Body
  focuses: FitnessFocus[]
  goals: Goals
  /**
   * What the weight metric is supposed to do. Null until set — an absent goal
   * is a real state, and inventing one would be deciding for the person.
   */
  weightGoal: WeightGoal | null
  plans: MealPlan[]
  activePlanId: string | null
  weights: WeightEntry[]
  /** Display preference for bodyweight and height; storage stays metric. */
  units: UnitSystem
}

export interface AppState {
  profiles: Profile[]
  activeProfileId: string
  /** Shared across every profile. */
  ingredients: Ingredient[]
  /** Shared across every profile. */
  meals: Meal[]
}
