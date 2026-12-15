import { createContext, type Dispatch } from 'react'
import type { AppState, Ingredient, Meal, MealPlan, Profile } from '../types'
import type { Action } from './reducer'

export interface Store {
  state: AppState
  dispatch: Dispatch<Action>
  /**
   * The profile in use. Everything personal — goals, plans, weigh-ins, units —
   * reads from here rather than from `state`, which holds only the shared
   * pantry and the roster.
   */
  profile: Profile
  /** Lookup maps, rebuilt only when the underlying lists change. */
  ingredientsById: Map<string, Ingredient>
  mealsById: Map<string, Meal>
  activePlan: MealPlan | null
}

export const StoreContext = createContext<Store | null>(null)
