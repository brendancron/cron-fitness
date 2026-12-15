import { buildSeedState } from '../data/seed'
import {
  atLeast,
  atMost,
  EMPTY_BODY,
  NO_GOAL,
  type AppState,
  type MealPlan,
  type Profile,
  type WeightEntry,
} from '../types'

const DAY_MS = 86_400_000

/**
 * Eight weeks of sample weigh-ins, ending today: a slow downward trend with the
 * day-to-day noise real bodyweight has, so the chart shows why the trailing
 * average is the line worth reading. Deterministic, so it looks the same each
 * time the app is reset.
 */
export function demoWeights(now = Date.now()): WeightEntry[] {
  const entries: WeightEntry[] = []
  let index = 0
  for (let daysAgo = 56; daysAgo >= 0; daysAgo -= 1) {
    // Roughly five weigh-ins a week, skipping a couple of days each week.
    if (daysAgo % 7 === 3 || daysAgo % 7 === 6) continue
    const trend = 82.5 - (56 - daysAgo) * 0.055
    // A fixed wobble, not random, so resets are reproducible.
    const noise = Math.sin(daysAgo * 1.7) * 0.42 + Math.cos(daysAgo * 0.9) * 0.28
    const at = new Date(now - daysAgo * DAY_MS)
    at.setHours(7, 30, 0, 0)
    entries.push({
      id: `wt_seed_${index++}`,
      kg: Math.round((trend + noise) * 10) / 10,
      at: at.toISOString(),
    })
  }
  return entries
}


const DEMO_PLANS: MealPlan[] = [
  {
    id: 'plan_seed_0',
    name: 'Training day',
    entries: [
      { id: 'pe_0a', mealId: 'meal_seed_0', slot: 'Breakfast', servings: 1 },
      { id: 'pe_0b', mealId: 'meal_seed_1', slot: 'Lunch', servings: 1 },
      { id: 'pe_0c', mealId: 'meal_seed_2', slot: 'Dinner', servings: 1 },
      { id: 'pe_0d', mealId: 'meal_seed_3', slot: 'Snack', servings: 1 },
    ],
  },
]

/**
 * The starter state with one person already using it — a plan laid out and two
 * months of weigh-ins. The app never ships this; it exists so reducer tests
 * have a populated profile to act on.
 */
export function buildDemoState(): AppState {
  const profile: Profile = {
    id: 'prof_demo_0',
    name: 'Me',
    color: 'blue',
    body: EMPTY_BODY,
    focuses: [],
    goals: {
      calories: atMost(2400),
      protein: atLeast(180),
      carbs: NO_GOAL,
      fat: NO_GOAL,
    },
    weightGoal: null,
    plans: DEMO_PLANS,
    activePlanId: 'plan_seed_0',
    weights: demoWeights(),
    units: 'imperial',
  }
  return { ...buildSeedState(), profiles: [profile], activeProfileId: profile.id }
}
