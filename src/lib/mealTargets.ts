import { atLeast, between, NO_GOAL, type Goals, type Macros } from '../types'
import { representativeGrams } from './macros'
import { clamp } from './format'

/**
 * The meal-size layer: what one meal should look like, given what the day is
 * supposed to do.
 *
 * Sitting downstream of the macro bounds the way those sit downstream of the
 * weight goal. The day's bounds are the only thing anyone sets, but nobody eats
 * a day — they eat a meal, and "1,879 calories and 165 g of protein" says
 * nothing about what to put on a plate at one o'clock. This turns the day into
 * a figure a single meal can be built against and judged on.
 *
 * It splits the day rather than inventing a second set of goals. Every number
 * here is derived: change the ceiling upstream and these move with it. There is
 * nothing to keep in sync and nothing to disagree with.
 */

/**
 * Protein per eating occasion, in grams per kilogram of bodyweight.
 *
 * Around 0.4 g/kg in one sitting is what it takes to drive the muscle-protein
 * response to its plateau; below that the meal is a partial stimulus however
 * good the daily total looks. The ceiling is the point past which more protein
 * in the same sitting stops buying more of that response — it is not wasted
 * food, it simply does its work as energy and substrate rather than as a
 * stimulus, which is an argument for moving some of it to another meal.
 *
 * The band is deliberately wide. These are population figures with real
 * spread, and a plan built to a tolerance tighter than the evidence supports
 * would be false precision.
 */
export const DOSE_G_PER_KG = 0.4
export const DOSE_CEILING_G_PER_KG = 0.55

/**
 * The same band without a bodyweight to scale it to — the familiar "20 to 40
 * grams a meal". Used when nobody has weighed in yet, and marked as the
 * fallback it is: a figure for an average adult rather than for this one.
 */
export const DOSE_GRAMS = 25
export const DOSE_CEILING_GRAMS = 40

/**
 * How many eating occasions the split is allowed to recommend.
 *
 * Three to five is where the distribution evidence actually lives. Fewer than
 * three and a day's protein cannot be delivered in doses this size without
 * every meal overshooting the ceiling; more than five and the meals get small
 * enough that some fall under the dose, which is the failure the even split
 * exists to avoid. Someone who eats twice a day is not doing something
 * forbidden — the tool just has no business recommending it.
 */
export const MIN_MEALS = 3
export const MAX_MEALS = 5

/** The counts offered side by side, so a choice can be seen rather than argued. */
export const MEAL_COUNTS: number[] = [3, 4, 5]

/**
 * How far either side of the even calorie share still counts as on target.
 *
 * Wide on purpose, and wider than it would be for protein. Evenness matters for
 * protein because each meal is a separate stimulus; for energy there is no such
 * mechanism — a day of equal meals and a day with a small breakfast and a large
 * dinner are the same day if they total the same. So the calorie figure here is
 * a convenience for building against, not a finding, and the band says so by
 * being loose enough to fit a real appetite.
 */
export const CALORIE_BAND = 0.2

/** Whether a per-meal protein figure lands inside the per-occasion band. */
export type DoseVerdict = 'short' | 'in-band' | 'over'

export interface Dose {
  /** The per-meal floor in grams, for this body. */
  grams: number
  ceiling: number
  /** Null when there is no weigh-in and the absolute fallback was used. */
  bodyKg: number | null
}

/**
 * The per-occasion band in grams: scaled to the body when there is one, and the
 * generic figures when there is not.
 */
export function doseFor(bodyKg: number | null): Dose {
  if (bodyKg !== null && bodyKg > 0) {
    return {
      grams: DOSE_G_PER_KG * bodyKg,
      ceiling: DOSE_CEILING_G_PER_KG * bodyKg,
      bodyKg,
    }
  }
  return { grams: DOSE_GRAMS, ceiling: DOSE_CEILING_GRAMS, bodyKg: null }
}

export function verdictFor(perMealProtein: number, dose: Dose): DoseVerdict {
  if (perMealProtein < dose.grams) return 'short'
  if (perMealProtein > dose.ceiling) return 'over'
  return 'in-band'
}

export interface MealTarget {
  meals: number
  /** Calorie ceiling for one meal. Null when the day has no calorie ceiling. */
  calories: number | null
  /** The slack either side of that figure. Null when there is no ceiling. */
  band: [number, number] | null
  /** Protein floor for one meal. Null when the day has no protein floor. */
  protein: number | null
  /** What that floor is per kilogram, when a bodyweight is known. */
  gPerKg: number | null
  /** How the per-meal protein sits against the per-occasion band. */
  dose: DoseVerdict | null
  /** The band itself, so the UI can show what the verdict was measured against. */
  doseBand: Dose
}

/**
 * The day divided by a number of meals.
 *
 * Both bounds split evenly, but they are not the same kind of number on the way
 * out: the calorie figure is a ceiling to stay under and the protein figure is
 * a floor to reach, exactly as they were set upstream. Splitting a ceiling by
 * four and calling the result a target would quietly turn "at most" into
 * "exactly", which is how a tool starts arguing with the goal it came from.
 *
 * Either half can come out null without touching the other: a profile with a
 * protein floor and no calorie ceiling still gets a protein figure per meal.
 */
export function mealTarget(goals: Goals, bodyKg: number | null, meals: number): MealTarget {
  const count = Math.max(1, Math.round(meals))
  const dailyCalories = goals.calories.max
  const dailyProtein = representativeGrams(goals.protein)
  const doseBand = doseFor(bodyKg)

  const calories = dailyCalories === null ? null : dailyCalories / count
  const protein = dailyProtein === null ? null : dailyProtein / count

  return {
    meals: count,
    calories,
    band: calories === null ? null : [calories * (1 - CALORIE_BAND), calories * (1 + CALORIE_BAND)],
    protein,
    gPerKg: protein !== null && bodyKg !== null && bodyKg > 0 ? protein / bodyKg : null,
    dose: protein === null ? null : verdictFor(protein, doseBand),
    doseBand,
  }
}

/**
 * How many meals the day's protein actually wants to be eaten in.
 *
 * Read off the protein floor rather than chosen: the fewest meals that keep
 * each one under the per-occasion ceiling. Fewer meals is the better answer
 * where the protein still fits in them — it is less cooking, less planning and
 * less to get wrong — so the recommendation only climbs when the dose forces
 * it. Clamped into the range the evidence covers, which means a day whose
 * protein cannot be delivered inside the band at any sensible count still
 * returns a number; the verdict on the target it produces is where that shows
 * up, rather than here in a silent failure.
 *
 * Null when there is no protein floor to divide — nothing to recommend from,
 * and a default count invented out of nowhere would be a worse answer than
 * admitting that.
 */
export function recommendMeals(goals: Goals, bodyKg: number | null): number | null {
  const dailyProtein = representativeGrams(goals.protein)
  if (dailyProtein === null || dailyProtein <= 0) return null
  const dose = doseFor(bodyKg)
  const fewest = Math.ceil(dailyProtein / dose.ceiling)
  return clamp(fewest, MIN_MEALS, MAX_MEALS)
}

/** Every offered count side by side, for choosing between. */
export function mealTargets(goals: Goals, bodyKg: number | null): MealTarget[] {
  return MEAL_COUNTS.map((meals) => mealTarget(goals, bodyKg, meals))
}

/**
 * The target as a set of bounds, so a meal is measured the same way a day is.
 *
 * A per-meal target is not a new kind of thing — it is a bound like any other,
 * and the app already knows how to draw one, judge a figure against one and
 * phrase what is left to do. Handing the meal slot back in that vocabulary
 * means the meal card reuses all of it rather than growing a second, slightly
 * different set of words for the same idea.
 *
 * Energy comes back as a range rather than a ceiling. A meal under its share is
 * not a failure the way one over it is, but it is worth knowing about, because
 * the energy it left behind has to be eaten somewhere else in the day. A range
 * says both things at once; a bare ceiling could only say one.
 *
 * Protein stays a floor, which is what it was upstream.
 */
export function slotGoals(target: MealTarget): Goals {
  return {
    calories: target.band === null ? NO_GOAL : between(Math.round(target.band[0]), Math.round(target.band[1])),
    protein: target.protein === null ? NO_GOAL : atLeast(Math.round(target.protein)),
    carbs: NO_GOAL,
    fat: NO_GOAL,
  }
}

/**
 * What a meal at the top of its band costs the rest of the day.
 *
 * The band exists so one meal can be bigger than its even share, but the day's
 * ceiling has not moved: every calorie taken above the share is one the
 * remaining meals no longer have. Positive when this meal is running over its
 * share, zero when it is not.
 */
export function borrowedFrom(totals: Macros, target: MealTarget): number {
  if (target.calories === null) return 0
  return Math.max(0, totals.calories - target.calories)
}

/** The sentence under the figures: what the split is, and why it is that. */
export function describeTarget(target: MealTarget): string {
  const { dose, doseBand, gPerKg, meals } = target
  if (dose === null) return 'Set a protein floor on the Goals page and this becomes a figure per meal.'

  const per =
    gPerKg !== null
      ? `${gPerKg.toFixed(2)} g/kg a meal`
      : `${Math.round(target.protein ?? 0)} g a meal`
  const band =
    doseBand.bodyKg !== null
      ? `the ${DOSE_G_PER_KG}–${DOSE_CEILING_G_PER_KG} g/kg a meal`
      : `the ${DOSE_GRAMS}–${DOSE_CEILING_GRAMS} g a meal`

  switch (dose) {
    case 'in-band':
      return `${meals} meals puts you at ${per} — inside ${band} that drives the muscle-protein response to its plateau.`
    case 'short':
      return `${meals} meals leaves ${per}, under ${band} band. Each meal is a partial stimulus; spread the day over fewer meals, or raise the floor.`
    case 'over':
      return `${meals} meals asks ${per}, over ${band} band. The protein still counts, but the extra in one sitting does nothing more for the response — another meal would use it better.`
  }
}
