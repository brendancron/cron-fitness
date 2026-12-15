import { useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { loadState, saveState } from '../lib/storage'
import { reducer } from './reducer'
import { StoreContext, type Store } from './context'

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState)

  useEffect(() => {
    saveState(state)
  }, [state])

  const ingredientsById = useMemo(
    () => new Map(state.ingredients.map((i) => [i.id, i])),
    [state.ingredients],
  )
  const mealsById = useMemo(() => new Map(state.meals.map((m) => [m.id, m])), [state.meals])
  const activePlan = useMemo(
    () => state.plans.find((p) => p.id === state.activePlanId) ?? state.plans[0] ?? null,
    [state.plans, state.activePlanId],
  )

  const value = useMemo<Store>(
    () => ({ state, dispatch, ingredientsById, mealsById, activePlan }),
    [state, ingredientsById, mealsById, activePlan],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
