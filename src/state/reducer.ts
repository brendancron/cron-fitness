import type {
  AppState,
  Goals,
  Ingredient,
  Meal,
  MealPlan,
  PlanEntry,
  Slot,
  UnitSystem,
  WeightEntry,
} from '../types'
import { buildSeedState } from '../data/seed'
import { id } from '../lib/format'

export type Action =
  | { type: 'goals/set'; goals: Goals }
  | { type: 'ingredient/add'; ingredient: Omit<Ingredient, 'id'> }
  | { type: 'ingredient/update'; ingredient: Ingredient }
  | { type: 'ingredient/remove'; id: string }
  | { type: 'meal/add'; name: string }
  | { type: 'meal/update'; meal: Meal }
  | { type: 'meal/remove'; id: string }
  | { type: 'meal/duplicate'; id: string }
  | { type: 'meal/addItem'; mealId: string; ingredientId: string; quantity: number }
  | { type: 'meal/setItemQuantity'; mealId: string; itemId: string; quantity: number }
  | { type: 'meal/removeItem'; mealId: string; itemId: string }
  | { type: 'plan/add'; name: string }
  | { type: 'plan/rename'; id: string; name: string }
  | { type: 'plan/remove'; id: string }
  | { type: 'plan/setActive'; id: string }
  | { type: 'plan/addEntry'; planId: string; mealId: string; slot: Slot; servings?: number }
  | { type: 'plan/addLooseIngredient'; planId: string; ingredientId: string; quantity: number; slot?: Slot }
  | { type: 'plan/setEntryServings'; planId: string; entryId: string; servings: number }
  | { type: 'plan/setEntrySlot'; planId: string; entryId: string; slot: Slot }
  | { type: 'plan/removeEntry'; planId: string; entryId: string }
  | { type: 'weight/add'; kg: number; at: string; note?: string }
  | { type: 'weight/update'; entry: WeightEntry }
  | { type: 'weight/remove'; id: string }
  | { type: 'units/set'; units: UnitSystem }
  | { type: 'state/replace'; state: AppState }
  | { type: 'state/reset' }

export const EXTRAS_NAME = 'Extras'

function mealsByIdOf(state: AppState): Map<string, Meal> {
  return new Map(state.meals.map((m) => [m.id, m]))
}

function mapMeal(state: AppState, mealId: string, fn: (meal: Meal) => Meal): AppState {
  return { ...state, meals: state.meals.map((m) => (m.id === mealId ? fn(m) : m)) }
}

function mapPlan(state: AppState, planId: string, fn: (plan: MealPlan) => MealPlan): AppState {
  return { ...state, plans: state.plans.map((p) => (p.id === planId ? fn(p) : p)) }
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'goals/set':
      return { ...state, goals: action.goals }

    case 'ingredient/add':
      return { ...state, ingredients: [...state.ingredients, { ...action.ingredient, id: id('ing') }] }

    case 'ingredient/update':
      return {
        ...state,
        ingredients: state.ingredients.map((i) => (i.id === action.ingredient.id ? action.ingredient : i)),
      }

    case 'ingredient/remove':
      // Drop the ingredient and any meal line that referenced it.
      return {
        ...state,
        ingredients: state.ingredients.filter((i) => i.id !== action.id),
        meals: state.meals.map((m) => ({
          ...m,
          items: m.items.filter((item) => item.ingredientId !== action.id),
        })),
      }

    case 'meal/add':
      return { ...state, meals: [...state.meals, { id: id('meal'), name: action.name, items: [] }] }

    case 'meal/update':
      return { ...state, meals: state.meals.map((m) => (m.id === action.meal.id ? action.meal : m)) }

    case 'meal/remove':
      return {
        ...state,
        meals: state.meals.filter((m) => m.id !== action.id),
        plans: state.plans.map((p) => ({
          ...p,
          entries: p.entries.filter((e) => e.mealId !== action.id),
        })),
      }

    case 'meal/duplicate': {
      const source = state.meals.find((m) => m.id === action.id)
      if (!source) return state
      const copy: Meal = {
        ...source,
        id: id('meal'),
        name: `${source.name} (copy)`,
        items: source.items.map((item) => ({ ...item, id: id('mi') })),
      }
      return { ...state, meals: [...state.meals, copy] }
    }

    case 'meal/addItem':
      return mapMeal(state, action.mealId, (meal) => {
        const existing = meal.items.find((item) => item.ingredientId === action.ingredientId)
        // Adding the same ingredient twice tops up the existing line.
        if (existing) {
          return {
            ...meal,
            items: meal.items.map((item) =>
              item.id === existing.id ? { ...item, quantity: item.quantity + action.quantity } : item,
            ),
          }
        }
        return {
          ...meal,
          items: [...meal.items, { id: id('mi'), ingredientId: action.ingredientId, quantity: action.quantity }],
        }
      })

    case 'meal/setItemQuantity':
      return mapMeal(state, action.mealId, (meal) => ({
        ...meal,
        items: meal.items.map((item) =>
          item.id === action.itemId ? { ...item, quantity: Math.max(0, action.quantity) } : item,
        ),
      }))

    case 'meal/removeItem':
      return mapMeal(state, action.mealId, (meal) => ({
        ...meal,
        items: meal.items.filter((item) => item.id !== action.itemId),
      }))

    case 'plan/add': {
      const plan: MealPlan = { id: id('plan'), name: action.name, entries: [] }
      return { ...state, plans: [...state.plans, plan], activePlanId: plan.id }
    }

    case 'plan/rename':
      return mapPlan(state, action.id, (plan) => ({ ...plan, name: action.name }))

    case 'plan/remove': {
      const plans = state.plans.filter((p) => p.id !== action.id)
      return {
        ...state,
        plans,
        activePlanId: state.activePlanId === action.id ? (plans[0]?.id ?? null) : state.activePlanId,
      }
    }

    case 'plan/setActive':
      return { ...state, activePlanId: action.id }

    case 'plan/addEntry': {
      const entry: PlanEntry = {
        id: id('pe'),
        mealId: action.mealId,
        slot: action.slot,
        servings: action.servings ?? 1,
      }
      return mapPlan(state, action.planId, (plan) => ({ ...plan, entries: [...plan.entries, entry] }))
    }

    /**
     * Drops a single ingredient straight into a plan. Plans hold meals, so the
     * ingredient lands in that plan's "Extras" meal, created on first use.
     */
    case 'plan/addLooseIngredient': {
      const plan = state.plans.find((p) => p.id === action.planId)
      if (!plan) return state

      const existingEntry = plan.entries.find((e) => mealsByIdOf(state).get(e.mealId)?.name === EXTRAS_NAME)
      const extras = existingEntry ? mealsByIdOf(state).get(existingEntry.mealId) : undefined

      if (extras) {
        return reducer(state, {
          type: 'meal/addItem',
          mealId: extras.id,
          ingredientId: action.ingredientId,
          quantity: action.quantity,
        })
      }

      const meal: Meal = {
        id: id('meal'),
        name: EXTRAS_NAME,
        items: [{ id: id('mi'), ingredientId: action.ingredientId, quantity: action.quantity }],
      }
      const entry: PlanEntry = { id: id('pe'), mealId: meal.id, slot: action.slot ?? 'Snack', servings: 1 }
      return {
        ...state,
        meals: [...state.meals, meal],
        plans: state.plans.map((p) =>
          p.id === action.planId ? { ...p, entries: [...p.entries, entry] } : p,
        ),
      }
    }

    case 'plan/setEntryServings':
      return mapPlan(state, action.planId, (plan) => ({
        ...plan,
        entries: plan.entries.map((e) =>
          e.id === action.entryId ? { ...e, servings: Math.max(0, action.servings) } : e,
        ),
      }))

    case 'plan/setEntrySlot':
      return mapPlan(state, action.planId, (plan) => ({
        ...plan,
        entries: plan.entries.map((e) => (e.id === action.entryId ? { ...e, slot: action.slot } : e)),
      }))

    case 'plan/removeEntry':
      return mapPlan(state, action.planId, (plan) => ({
        ...plan,
        entries: plan.entries.filter((e) => e.id !== action.entryId),
      }))

    case 'weight/add':
      return {
        ...state,
        weights: [...state.weights, { id: id('wt'), kg: action.kg, at: action.at, note: action.note }],
      }

    case 'weight/update':
      return {
        ...state,
        weights: state.weights.map((w) => (w.id === action.entry.id ? action.entry : w)),
      }

    case 'weight/remove':
      return { ...state, weights: state.weights.filter((w) => w.id !== action.id) }

    case 'units/set':
      return { ...state, units: action.units }

    case 'state/replace':
      return action.state

    case 'state/reset':
      return buildSeedState()

    default:
      return state
  }
}
