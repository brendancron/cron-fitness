import type { CSSProperties } from 'react'
import type { MacroKey } from '../types'

/** Categorical slot per macro — fixed, never cycled. */
export const MACRO_VAR: Record<MacroKey, string> = {
  protein: 'var(--protein)',
  carbs: 'var(--carbs)',
  fat: 'var(--fat)',
  calories: 'var(--calories)',
}

/** Sets the local --mark role a meter, dot or segment paints itself with. */
export function markStyle(key: MacroKey): CSSProperties {
  return { ['--mark' as string]: MACRO_VAR[key] }
}
