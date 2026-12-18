import { describe, expect, it } from 'vitest'
import {
  CALORIE_BAND,
  describeTarget,
  DOSE_CEILING_GRAMS,
  DOSE_CEILING_G_PER_KG,
  DOSE_GRAMS,
  DOSE_G_PER_KG,
  doseFor,
  borrowedFrom,
  MAX_MEALS,
  mealTarget,
  mealTargets,
  MEAL_COUNTS,
  MIN_MEALS,
  recommendMeals,
  slotGoals,
  verdictFor,
} from '../lib/mealTargets'
import { atLeast, atMost, EMPTY_MACROS, NO_GOAL, type Goals, type Macros } from '../types'
import { statusForGoal } from '../lib/macros'

/** Brendan's actual bounds: the case the layer was built for. */
const GOALS: Goals = {
  calories: atMost(1879),
  protein: atLeast(165),
  carbs: NO_GOAL,
  fat: NO_GOAL,
}

const BODY_KG = 86

function macros(patch: Partial<Macros>): Macros {
  return { ...EMPTY_MACROS, ...patch }
}

describe('doseFor', () => {
  it('scales the per-occasion band to the body', () => {
    const dose = doseFor(80)
    expect(dose.grams).toBeCloseTo(32, 5)
    expect(dose.ceiling).toBeCloseTo(44, 5)
    expect(dose.bodyKg).toBe(80)
  })

  it('falls back to absolute grams with no weigh-in, and says so', () => {
    const dose = doseFor(null)
    expect(dose.grams).toBe(DOSE_GRAMS)
    expect(dose.ceiling).toBe(DOSE_CEILING_GRAMS)
    // Null bodyKg is what the UI reads to mark the figure as generic.
    expect(dose.bodyKg).toBeNull()
  })

  it('treats a nonsense weight as no weight rather than dividing by it', () => {
    expect(doseFor(0).bodyKg).toBeNull()
    expect(doseFor(-5).bodyKg).toBeNull()
  })
})

describe('verdictFor', () => {
  const dose = doseFor(80) // 32 g to 44 g

  it('places a figure against the band', () => {
    expect(verdictFor(20, dose)).toBe('short')
    expect(verdictFor(40, dose)).toBe('in-band')
    expect(verdictFor(60, dose)).toBe('over')
  })

  it('counts both edges as inside', () => {
    expect(verdictFor(32, dose)).toBe('in-band')
    expect(verdictFor(44, dose)).toBe('in-band')
  })
})

describe('mealTarget', () => {
  it('divides the day evenly', () => {
    const target = mealTarget(GOALS, BODY_KG, 3)
    expect(target.calories).toBeCloseTo(1879 / 3, 5)
    expect(target.protein).toBeCloseTo(55, 5)
    expect(target.meals).toBe(3)
  })

  it('bands the calorie figure either side', () => {
    const [lo, hi] = mealTarget(GOALS, BODY_KG, 3).band!
    expect(lo).toBeCloseTo((1879 / 3) * (1 - CALORIE_BAND), 5)
    expect(hi).toBeCloseTo((1879 / 3) * (1 + CALORIE_BAND), 5)
  })

  it('reports the per-meal protein per kilogram, and judges it', () => {
    const target = mealTarget(GOALS, BODY_KG, 3)
    // 55 g into 86 kg is 0.64 g/kg — past the ceiling for one sitting.
    expect(target.gPerKg).toBeCloseTo(0.64, 2)
    expect(target.dose).toBe('over')
    expect(mealTarget(GOALS, BODY_KG, 4).dose).toBe('in-band')
  })

  it('holds each half independently of the other', () => {
    const proteinOnly = mealTarget({ ...GOALS, calories: NO_GOAL }, BODY_KG, 4)
    expect(proteinOnly.calories).toBeNull()
    expect(proteinOnly.band).toBeNull()
    expect(proteinOnly.protein).toBeCloseTo(41.25, 5)

    const caloriesOnly = mealTarget({ ...GOALS, protein: NO_GOAL }, BODY_KG, 4)
    expect(caloriesOnly.protein).toBeNull()
    expect(caloriesOnly.dose).toBeNull()
    expect(caloriesOnly.calories).toBeCloseTo(1879 / 4, 5)
  })

  it('has no g/kg figure without a weigh-in, but still splits the day', () => {
    const target = mealTarget(GOALS, null, 4)
    expect(target.gPerKg).toBeNull()
    expect(target.protein).toBeCloseTo(41.25, 5)
    // 41 g against the generic 25-40 g band is just over it.
    expect(target.dose).toBe('over')
  })

  it('splits a ceiling-only protein bound off the ceiling', () => {
    // representativeGrams prefers the floor; with only a max it uses that.
    const target = mealTarget({ ...GOALS, protein: atMost(200) }, BODY_KG, 4)
    expect(target.protein).toBeCloseTo(50, 5)
  })

  it('never divides by zero meals', () => {
    expect(mealTarget(GOALS, BODY_KG, 0).meals).toBe(1)
    expect(mealTarget(GOALS, BODY_KG, 0).protein).toBeCloseTo(165, 5)
  })
})

describe('recommendMeals', () => {
  it('takes the fewest meals that keep each one under the per-occasion ceiling', () => {
    // 165 g over an 86 kg body: the ceiling is 47.3 g, so four meals is the
    // first count that fits. Three would ask 55 g of one sitting.
    expect(recommendMeals(GOALS, 86)).toBe(4)
  })

  it('climbs only when the dose forces it', () => {
    // A lighter body has a lower ceiling, so the same protein needs more meals.
    expect(recommendMeals(GOALS, 60)).toBe(5)
    // A smaller floor fits in three.
    expect(recommendMeals({ ...GOALS, protein: atLeast(120) }, 86)).toBe(3)
  })

  it('stays inside the range the evidence covers', () => {
    expect(recommendMeals({ ...GOALS, protein: atLeast(40) }, 86)).toBe(MIN_MEALS)
    expect(recommendMeals({ ...GOALS, protein: atLeast(400) }, 60)).toBe(MAX_MEALS)
  })

  it('declines to recommend with no protein floor to divide', () => {
    expect(recommendMeals({ ...GOALS, protein: NO_GOAL }, 86)).toBeNull()
    expect(recommendMeals({ ...GOALS, protein: atLeast(0) }, 86)).toBeNull()
  })

  it('recommends a count whose target lands in the band, wherever one exists', () => {
    for (const kg of [70, 86, 110]) {
      const meals = recommendMeals(GOALS, kg)!
      expect(mealTarget(GOALS, kg, meals).dose).toBe('in-band')
    }
  })

  it('reports the overshoot rather than hiding it when no count can fit', () => {
    // 165 g on a 55 kg body is 3 g/kg — above anything the goals layer would
    // write, but a floor can be typed by hand. Five meals is the most this
    // recommends, and 33 g still clears that body's 30.25 g ceiling. The clamp
    // holds, and the target it produces says plainly that it does not fit.
    expect(recommendMeals(GOALS, 55)).toBe(MAX_MEALS)
    expect(mealTarget(GOALS, 55, MAX_MEALS).dose).toBe('over')
  })
})

describe('mealTargets', () => {
  it('offers every count side by side', () => {
    expect(mealTargets(GOALS, BODY_KG).map((t) => t.meals)).toEqual(MEAL_COUNTS)
  })

  it('makes the meals smaller as the count rises', () => {
    const [three, four, five] = mealTargets(GOALS, BODY_KG)
    expect(three.calories!).toBeGreaterThan(four.calories!)
    expect(four.calories!).toBeGreaterThan(five.calories!)
  })
})

describe('slotGoals', () => {
  const target = mealTarget(GOALS, BODY_KG, 4) // 469.75 cal, 41.25 g

  it('hands energy back as a range and protein as a floor', () => {
    const slot = slotGoals(target)
    expect(slot.calories).toEqual({ min: 376, max: 564 })
    expect(slot.protein).toEqual({ min: 41, max: null })
  })

  it('leaves untargeted macros untargeted', () => {
    const slot = slotGoals(target)
    expect(slot.carbs).toEqual(NO_GOAL)
    expect(slot.fat).toEqual(NO_GOAL)
  })

  it('judges a meal through the same statuses a day uses', () => {
    const slot = slotGoals(target)
    expect(statusForGoal(470, slot.calories)).toBe('met')
    expect(statusForGoal(700, slot.calories)).toBe('over')
    expect(statusForGoal(200, slot.calories)).toBe('short')
    expect(statusForGoal(42, slot.protein)).toBe('met')
    expect(statusForGoal(20, slot.protein)).toBe('short')
    // A floor has no upper edge to breach, however much protein is in the meal.
    expect(statusForGoal(90, slot.protein)).toBe('met')
  })

  it('carries a missing bound straight through', () => {
    const bare = mealTarget({ calories: NO_GOAL, protein: NO_GOAL, carbs: NO_GOAL, fat: NO_GOAL }, null, 4)
    const slot = slotGoals(bare)
    expect(slot.calories).toEqual(NO_GOAL)
    expect(slot.protein).toEqual(NO_GOAL)
    expect(statusForGoal(900, slot.calories)).toBe('untracked')
  })
})

describe('borrowedFrom', () => {
  const target = mealTarget(GOALS, BODY_KG, 4) // 469.75 cal a meal

  it('counts what a meal takes above its even share', () => {
    expect(borrowedFrom(macros({ calories: 600 }), target)).toBeCloseTo(130.25, 5)
  })

  it('is zero for a meal at or under its share, not a negative', () => {
    expect(borrowedFrom(macros({ calories: 469.75 }), target)).toBe(0)
    expect(borrowedFrom(macros({ calories: 300 }), target)).toBe(0)
  })

  it('has nothing to say when the day has no ceiling', () => {
    const unbounded = mealTarget({ ...GOALS, calories: NO_GOAL }, BODY_KG, 4)
    expect(borrowedFrom(macros({ calories: 900 }), unbounded)).toBe(0)
  })
})

describe('describeTarget', () => {
  it('names the band it measured against', () => {
    const sentence = describeTarget(mealTarget(GOALS, BODY_KG, 4))
    expect(sentence).toContain(`${DOSE_G_PER_KG}–${DOSE_CEILING_G_PER_KG} g/kg`)
    expect(sentence).toContain('0.48 g/kg a meal')
  })

  it('uses the absolute band when there is no body to scale to', () => {
    const sentence = describeTarget(mealTarget(GOALS, null, 4))
    expect(sentence).toContain(`${DOSE_GRAMS}–${DOSE_CEILING_GRAMS} g`)
    expect(sentence).not.toContain('g/kg')
  })

  it('says what to do about a count that misses the band', () => {
    expect(describeTarget(mealTarget(GOALS, BODY_KG, 3))).toContain('another meal')
    expect(describeTarget(mealTarget(GOALS, BODY_KG, 5))).toContain('fewer meals')
  })

  it('points at the goals page when there is no floor to split', () => {
    expect(describeTarget(mealTarget({ ...GOALS, protein: NO_GOAL }, BODY_KG, 4))).toContain('Goals page')
  })
})
