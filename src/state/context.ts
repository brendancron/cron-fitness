import { createContext, type Dispatch } from 'react'
import type { AppState, Ingredient, Meal, MealPlan, Profile } from '../types'
import type { Action } from './reducer'

export interface Store {
  state: AppState
  dispatch: Dispatch<Action>
  /**
   * The profile in use, or null before anyone has been created. Everything
   * personal — goals, plans, weigh-ins, units — reads from here rather than
   * from `state`, which holds only the shared pantry and the roster.
   *
   * Screens behind the setup gate should use `useProfile`, which narrows this.
   */
  profile: Profile | null
  /** Lookup maps, rebuilt only when the underlying lists change. */
  ingredientsById: Map<string, Ingredient>
  mealsById: Map<string, Meal>
  activePlan: MealPlan | null
}

export const StoreContext = createContext<Store | null>(null)
