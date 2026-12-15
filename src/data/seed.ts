import {
  atLeast,
  atMost,
  EMPTY_BODY,
  NO_GOAL,
  type AppState,
  type Ingredient,
  type Meal,
  type MealPlan,
  type Profile,
  type WeightEntry,
} from '../types'

/**
 * Starter pantry, in US customary servings. Values come from standard reference
 * tables — edit any of them to match the labels you actually buy. Macronutrient
 * amounts stay in grams because that is what every nutrition label prints.
 */
const PANTRY: Omit<Ingredient, 'id'>[] = [
  // Protein
  { name: 'Chicken breast, raw', servingSize: 4, servingUnit: 'oz', calories: 136, protein: 26, carbs: 0, fat: 2.9, fiber: 0 },
  { name: 'Ground beef, 95% lean', servingSize: 4, servingUnit: 'oz', calories: 155, protein: 24, carbs: 0, fat: 5.7, fiber: 0 },
  { name: 'Salmon fillet', servingSize: 4, servingUnit: 'oz', calories: 236, protein: 23, carbs: 0, fat: 15, fiber: 0 },
  { name: 'Egg whites', servingSize: 1, servingUnit: 'cup', calories: 126, protein: 26, carbs: 1.7, fat: 0.5, fiber: 0 },
  { name: 'Greek yogurt, nonfat', servingSize: 1, servingUnit: 'cup', calories: 134, protein: 23, carbs: 8.2, fat: 0.9, fiber: 0 },
  { name: 'Cottage cheese, low fat', servingSize: 1, servingUnit: 'cup', calories: 163, protein: 28, carbs: 6.1, fat: 2.3, fiber: 0 },
  { name: 'Firm tofu', servingSize: 3, servingUnit: 'oz', calories: 122, protein: 15, carbs: 2.4, fat: 7.4, fiber: 2 },
  { name: 'Canned tuna in water, drained', servingSize: 3, servingUnit: 'oz', calories: 99, protein: 22, carbs: 0, fat: 0.7, fiber: 0 },
  { name: 'Whole egg', servingSize: 1, servingUnit: 'piece', calories: 72, protein: 6.3, carbs: 0.4, fat: 4.8, fiber: 0 },
  { name: 'Whey protein powder', servingSize: 1, servingUnit: 'scoop', calories: 120, protein: 24, carbs: 3, fat: 1.5, fiber: 0 },

  // Carbs
  { name: 'White rice, dry', servingSize: 1, servingUnit: 'cup', calories: 666, protein: 12, carbs: 147, fat: 1.1, fiber: 2.4 },
  { name: 'Brown rice, dry', servingSize: 1, servingUnit: 'cup', calories: 697, protein: 15, carbs: 145, fat: 5.5, fiber: 6.5 },
  { name: 'Rolled oats', servingSize: 1, servingUnit: 'cup', calories: 341, protein: 12, carbs: 61, fat: 5.9, fiber: 9.1 },
  { name: 'Sweet potato, raw', servingSize: 1, servingUnit: 'cup', calories: 114, protein: 2.1, carbs: 27, fat: 0.1, fiber: 4 },
  { name: 'Potato, raw', servingSize: 1, servingUnit: 'cup', calories: 116, protein: 3, carbs: 26, fat: 0.2, fiber: 3.3 },
  { name: 'Pasta, dry', servingSize: 2, servingUnit: 'oz', calories: 211, protein: 7.4, carbs: 43, fat: 0.9, fiber: 1.8 },
  { name: 'Blueberries', servingSize: 1, servingUnit: 'cup', calories: 84, protein: 1, carbs: 21, fat: 0.4, fiber: 3.6 },
  { name: 'Black beans, canned', servingSize: 1, servingUnit: 'cup', calories: 218, protein: 14, carbs: 38, fat: 0.7, fiber: 15 },
  { name: 'Whole wheat bread', servingSize: 1, servingUnit: 'slice', calories: 82, protein: 4, carbs: 13.8, fat: 1.1, fiber: 2.1 },
  { name: 'Banana', servingSize: 1, servingUnit: 'piece', calories: 105, protein: 1.3, carbs: 27, fat: 0.4, fiber: 3.1 },
  { name: 'Granola bar', servingSize: 1, servingUnit: 'unit', calories: 190, protein: 4, carbs: 29, fat: 7, fiber: 3 },

  // Fat
  { name: 'Almonds', servingSize: 1, servingUnit: 'oz', calories: 164, protein: 6, carbs: 6.1, fat: 14, fiber: 3.5 },
  { name: 'Avocado', servingSize: 1, servingUnit: 'cup', calories: 240, protein: 3, carbs: 13, fat: 22, fiber: 10 },
  { name: 'Cheddar cheese', servingSize: 1, servingUnit: 'oz', calories: 114, protein: 7.1, carbs: 0.4, fat: 9.4, fiber: 0 },
  { name: 'Olive oil', servingSize: 1, servingUnit: 'tbsp', calories: 119, protein: 0, carbs: 0, fat: 13.5, fiber: 0 },
  { name: 'Peanut butter', servingSize: 1, servingUnit: 'tbsp', calories: 94, protein: 3.6, carbs: 3.2, fat: 8, fiber: 0.9 },

  // Vegetables and extras
  { name: 'Broccoli, raw', servingSize: 1, servingUnit: 'cup', calories: 31, protein: 2.5, carbs: 6, fat: 0.4, fiber: 2.4 },
  { name: 'Spinach, raw', servingSize: 1, servingUnit: 'cup', calories: 6.9, protein: 0.9, carbs: 1.1, fat: 0.1, fiber: 0.7 },
  { name: 'Bell pepper, raw', servingSize: 1, servingUnit: 'cup', calories: 46, protein: 1.5, carbs: 8.9, fat: 0.4, fiber: 3.1 },
  { name: 'Onion, raw', servingSize: 1, servingUnit: 'cup', calories: 64, protein: 1.8, carbs: 15, fat: 0.2, fiber: 2.7 },
  { name: 'Milk, 2%', servingSize: 1, servingUnit: 'cup', calories: 122, protein: 8.8, carbs: 12, fat: 4.4, fiber: 0 },
]

function withIds(): Ingredient[] {
  return PANTRY.map((item, index) => ({ ...item, id: `ing_seed_${index}` }))
}

/** Looks an ingredient up by name so the seed meals stay readable. */
function pick(list: Ingredient[], name: string): string {
  const found = list.find((i) => i.name === name)
  if (!found) throw new Error(`Seed ingredient missing: ${name}`)
  return found.id
}

const DAY_MS = 86_400_000

/**
 * Eight weeks of sample weigh-ins, ending today: a slow downward trend with the
 * day-to-day noise real bodyweight has, so the chart shows why the trailing
 * average is the line worth reading. Deterministic, so it looks the same each
 * time the app is reset.
 */
function buildSeedWeights(now = Date.now()): WeightEntry[] {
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

export function buildSeedState(): AppState {
  const ingredients = withIds()
  const ref = (name: string) => pick(ingredients, name)

  const meals: Meal[] = [
    {
      id: 'meal_seed_0',
      name: 'Protein oats',
      notes: 'Oats cooked in milk, whey stirred in off the heat.',
      items: [
        { id: 'mi_0a', ingredientId: ref('Rolled oats'), quantity: 0.75 },
        { id: 'mi_0b', ingredientId: ref('Milk, 2%'), quantity: 1 },
        { id: 'mi_0c', ingredientId: ref('Whey protein powder'), quantity: 1 },
        { id: 'mi_0d', ingredientId: ref('Banana'), quantity: 1 },
      ],
    },
    {
      id: 'meal_seed_1',
      name: 'Chicken and rice bowl',
      notes: 'Rice is measured dry.',
      items: [
        { id: 'mi_1a', ingredientId: ref('Chicken breast, raw'), quantity: 7 },
        { id: 'mi_1b', ingredientId: ref('White rice, dry'), quantity: 0.5 },
        { id: 'mi_1c', ingredientId: ref('Broccoli, raw'), quantity: 1.5 },
        { id: 'mi_1d', ingredientId: ref('Olive oil'), quantity: 1 },
      ],
    },
    {
      id: 'meal_seed_2',
      name: 'Salmon, potatoes and greens',
      items: [
        { id: 'mi_2a', ingredientId: ref('Salmon fillet'), quantity: 5 },
        { id: 'mi_2b', ingredientId: ref('Potato, raw'), quantity: 2 },
        { id: 'mi_2c', ingredientId: ref('Spinach, raw'), quantity: 3 },
        { id: 'mi_2d', ingredientId: ref('Olive oil'), quantity: 1 },
      ],
    },
    {
      id: 'meal_seed_3',
      name: 'Yogurt and berries',
      items: [
        { id: 'mi_3a', ingredientId: ref('Greek yogurt, nonfat'), quantity: 1 },
        { id: 'mi_3b', ingredientId: ref('Blueberries'), quantity: 0.75 },
        { id: 'mi_3c', ingredientId: ref('Almonds'), quantity: 0.75 },
      ],
    },
  ]

  const plans: MealPlan[] = [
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

  // A fresh install is one unnamed person; the avatar menu renames or adds more.
  const profile: Profile = {
    id: 'prof_seed_0',
    name: 'Me',
    color: 'blue',
    body: EMPTY_BODY,
    focuses: [],
    goals: {
      // Bounds, not absolutes, and only on the two things most people want to
      // hold steady. Carbs and fat are counted but left free, so a carb-heavy
      // or fat-heavy day is fine as long as energy and protein hold. The
      // Starting points card on the Goals screen offers other shapes.
      calories: atMost(2400),
      protein: atLeast(180),
      carbs: NO_GOAL,
      fat: NO_GOAL,
    },
    plans,
    activePlanId: 'plan_seed_0',
    weights: buildSeedWeights(),
    units: 'imperial',
  }

  return {
    profiles: [profile],
    activeProfileId: profile.id,
    // Shared: one person adding a food makes it available to everyone.
    ingredients,
    meals,
  }
}
