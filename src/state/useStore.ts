import { useContext } from 'react'
import { StoreContext, type Store } from './context'
import type { Profile } from '../types'

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside <StoreProvider>')
  return store
}

/**
 * The active profile, for screens that only render once one exists. Throwing
 * here is right: reaching this with nobody created means the setup gate was
 * bypassed, which is a bug rather than a state to paper over.
 */
export function useProfile(): Profile {
  const { profile } = useStore()
  if (!profile) throw new Error('useProfile must be used behind the profile setup gate')
  return profile
}
