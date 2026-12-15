import type {
  AppState,
  Goals,
  Ingredient,
  Meal,
  MealPlan,
  PlanEntry,
  Profile,
  Slot,
  UnitSystem,
  WeightEntry,
  WeightGoal,
} from '../types'
import { buildSeedState } from '../data/seed'
import { id } from '../lib/format'
import { createProfile, type NewProfileInput } from '../lib/profiles'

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
  | { type: 'profile/add'; input: NewProfileInput; startWeightKg?: number }
  | { type: 'profile/update'; profile: Profile }
  | { type: 'profile/remove'; id: string }
  | { type: 'profile/setActive'; id: string }
  /** The goal generates the macro bounds, so both land in one transition. */
  | { type: 'weightGoal/set'; goal: WeightGoal; goals: Goals }
  | { type: 'weightGoal/clear' }
  | { type: 'state/replace'; state: AppState }
  | { type: 'state/reset' }

export const EXTRAS_NAME = 'Extras'

function mealsByIdOf(state: AppState): Map<string, Meal> {
  return new Map(state.meals.map((m) => [m.id, m]))
}

function mapMeal(state: AppState, mealId: string, fn: (meal: Meal) => Meal): AppState {
  return { ...state, meals: state.meals.map((m) => (m.id === mealId ? fn(m) : m)) }
}

/** The profile every personal action applies to. */
export function activeProfile(state: AppState): Profile {
  return state.profiles.find((p) => p.id === state.activeProfileId) ?? state.profiles[0]
}

function mapActiveProfile(state: AppState, fn: (profile: Profile) => Profile): AppState {
  const target = activeProfile(state)
  if (!target) return state
  return { ...state, profiles: state.profiles.map((p) => (p.id === target.id ? fn(p) : p)) }
}

function mapPlan(state: AppState, planId: string, fn: (plan: MealPlan) => MealPlan): AppState {
  return mapActiveProfile(state, (profile) => ({
    ...profile,
    plans: profile.plans.map((p) => (p.id === planId ? fn(p) : p)),
  }))
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'goals/set':
      return mapActiveProfile(state, (profile) => ({ ...profile, goals: action.goals }))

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
        // Meals are shared, so the entry has to go from every profile's plans.
        profiles: state.profiles.map((profile) => ({
          ...profile,
          plans: profile.plans.map((p) => ({
            ...p,
            entries: p.entries.filter((e) => e.mealId !== action.id),
          })),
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
      return mapActiveProfile(state, (profile) => ({
        ...profile,
        plans: [...profile.plans, plan],
        activePlanId: plan.id,
      }))
    }

    case 'plan/rename':
      return mapPlan(state, action.id, (plan) => ({ ...plan, name: action.name }))

    case 'plan/remove':
      return mapActiveProfile(state, (profile) => {
        const plans = profile.plans.filter((p) => p.id !== action.id)
        return {
          ...profile,
          plans,
          activePlanId:
            profile.activePlanId === action.id ? (plans[0]?.id ?? null) : profile.activePlanId,
        }
      })

    case 'plan/setActive':
      return mapActiveProfile(state, (profile) => ({ ...profile, activePlanId: action.id }))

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
      const plan = activeProfile(state)?.plans.find((p) => p.id === action.planId)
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
      return mapActiveProfile(
        { ...state, meals: [...state.meals, meal] },
        (profile) => ({
          ...profile,
          plans: profile.plans.map((p) =>
            p.id === action.planId ? { ...p, entries: [...p.entries, entry] } : p,
          ),
        }),
      )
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
      return mapActiveProfile(state, (profile) => ({
        ...profile,
        weights: [
          ...profile.weights,
          { id: id('wt'), kg: action.kg, at: action.at, note: action.note },
        ],
      }))

    case 'weight/update':
      return mapActiveProfile(state, (profile) => ({
        ...profile,
        weights: profile.weights.map((w) => (w.id === action.entry.id ? action.entry : w)),
      }))

    case 'weight/remove':
      return mapActiveProfile(state, (profile) => ({
        ...profile,
        weights: profile.weights.filter((w) => w.id !== action.id),
      }))

    case 'units/set':
      return mapActiveProfile(state, (profile) => ({ ...profile, units: action.units }))

    case 'profile/add': {
      const profile = createProfile(action.input)
      // The weight given at sign-up is a real first weigh-in, not a separate field.
      const seeded =
        typeof action.startWeightKg === 'number' && action.startWeightKg > 0
          ? {
              ...profile,
              weights: [{ id: id('wt'), kg: action.startWeightKg, at: new Date().toISOString() }],
            }
          : profile
      return { ...state, profiles: [...state.profiles, seeded], activeProfileId: seeded.id }
    }

    case 'profile/update':
      return {
        ...state,
        profiles: state.profiles.map((p) => (p.id === action.profile.id ? action.profile : p)),
      }

    case 'profile/remove': {
      // Removing the last one is allowed: it returns the app to profile setup.
      const profiles = state.profiles.filter((p) => p.id !== action.id)
      return {
        ...state,
        profiles,
        activeProfileId: profiles.some((p) => p.id === state.activeProfileId)
          ? state.activeProfileId
          : (profiles[0]?.id ?? ''),
      }
    }

    case 'weightGoal/set':
      return mapActiveProfile(state, (p) => ({ ...p, weightGoal: action.goal, goals: action.goals }))

    case 'weightGoal/clear':
      return mapActiveProfile(state, (p) => ({ ...p, weightGoal: null }))

    case 'profile/setActive':
      return state.profiles.some((p) => p.id === action.id)
        ? { ...state, activeProfileId: action.id }
        : state

    case 'state/replace':
      return action.state

    case 'state/reset':
      return buildSeedState()

    default:
      return state
  }
}
