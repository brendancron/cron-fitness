import { createContext, type Dispatch } from 'react'
import type { AppState, Ingredient, Meal, MealPlan } from '../types'
import type { Action } from './reducer'

export interface Store {
  state: AppState
  dispatch: Dispatch<Action>
  /** Lookup maps, rebuilt only when the underlying lists change. */
  ingredientsById: Map<string, Ingredient>
  mealsById: Map<string, Meal>
  activePlan: MealPlan | null
}

export const StoreContext = createContext<Store | null>(null)
