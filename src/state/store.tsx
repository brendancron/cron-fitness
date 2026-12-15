import { useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { loadState, saveState } from '../lib/storage'
import { reducer } from './reducer'
import { StoreContext, type Store } from './context'
import { activeProfileOf } from '../lib/profiles'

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
  const profile = useMemo(
    () => activeProfileOf(state.profiles, state.activeProfileId),
    [state.profiles, state.activeProfileId],
  )
  const activePlan = useMemo(
    () => profile?.plans.find((p) => p.id === profile.activePlanId) ?? profile?.plans[0] ?? null,
    [profile],
  )

  const value = useMemo<Store>(
    () => ({ state, dispatch, profile, ingredientsById, mealsById, activePlan }),
    [state, profile, ingredientsById, mealsById, activePlan],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
