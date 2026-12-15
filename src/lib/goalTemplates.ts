import { atLeast, atMost, NO_GOAL, type Goals, type MacroKey } from '../types'
import { goalKind, gramsFromSplit, representativeGrams, MACRO_KEYS } from './macros'

/**
 * The numbers a template builds from: whatever the person already has, or an
 * estimate. A template decides the *shape* of the bounds; the anchor decides
 * the figures.
 */
export interface Anchor {
  calories: number
  protein: number
}

export interface GoalTemplate {
  id: string
  name: string
  description: string
  build(anchor: Anchor): Goals
}

/** A minimum fat intake, as a fifth of energy — a health floor, not a target. */
function fatFloor(calories: number): number {
  return Math.round((calories * 0.2) / 9 / 5) * 5
}

function split(anchor: Anchor, percentages: { protein: number; carbs: number; fat: number }): Goals {
  const grams = gramsFromSplit(anchor.calories, percentages)
  return {
    calories: atMost(anchor.calories),
    protein: atLeast(grams.protein),
    carbs: atMost(grams.carbs),
    fat: atMost(grams.fat),
  }
}

/**
 * Common ways people actually set this up. None is the "right" one — the point
 * of offering them is that the app holds no opinion about which macros you care
 * about, and switching between them is one click.
 */
export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    id: 'energy-protein',
    name: 'Calories and protein only',
    description:
      'A ceiling on energy and a floor on protein. Carbs and fat are counted but left free, so a fat-heavy or carb-heavy day is fine as long as the two that matter hold.',
    build: (anchor) => ({
      calories: atMost(anchor.calories),
      protein: atLeast(anchor.protein),
      carbs: NO_GOAL,
      fat: NO_GOAL,
    }),
  },
  {
    id: 'energy-protein-fat-floor',
    name: 'Calories, protein and a fat floor',
    description:
      'The same, plus a minimum fat intake so a very low-fat day does not slip through unnoticed. Carbs stay free.',
    build: (anchor) => ({
      calories: atMost(anchor.calories),
      protein: atLeast(anchor.protein),
      carbs: NO_GOAL,
      fat: atLeast(fatFloor(anchor.calories)),
    }),
  },
  {
    id: 'split-balanced',
    name: 'Full split, balanced',
    description: 'Every macro bounded, from a 30 / 40 / 30 share of energy. Protein as a floor, the rest as ceilings.',
    build: (anchor) => split(anchor, { protein: 30, carbs: 40, fat: 30 }),
  },
  {
    id: 'split-lower-carb',
    name: 'Full split, lower carb',
    description: 'Every macro bounded, from a 35 / 25 / 40 share of energy.',
    build: (anchor) => split(anchor, { protein: 35, carbs: 25, fat: 40 }),
  },
  {
    id: 'track-only',
    name: 'Track only',
    description: 'No bounds at all. Everything is still counted and shown, and nothing is judged or suggested.',
    build: () => ({ calories: NO_GOAL, protein: NO_GOAL, carbs: NO_GOAL, fat: NO_GOAL }),
  },
]

/** The anchor implied by whatever is set now, falling back to sane figures. */
export function anchorFrom(goals: Goals, fallback: Anchor = { calories: 2400, protein: 180 }): Anchor {
  return {
    calories: representativeGrams(goals.calories) ?? fallback.calories,
    protein: representativeGrams(goals.protein) ?? fallback.protein,
  }
}

/**
 * Names the template these bounds are exactly, if any. Shape alone is not
 * enough — two full splits have the same shape and differ only in their
 * figures — so this compares the bounds themselves. Adjust any row and the
 * match drops, which is the honest answer: the bounds are now your own.
 */
export function matchingTemplate(goals: Goals): GoalTemplate | null {
  const anchor = anchorFrom(goals)
  const same = (a: Goals, b: Goals) =>
    MACRO_KEYS.every((key) => a[key].min === b[key].min && a[key].max === b[key].max)
  return GOAL_TEMPLATES.find((template) => same(template.build(anchor), goals)) ?? null
}

/**
 * Updates the figures inside the bounds that already exist, keeping every
 * macro's shape exactly as it is. A macro with no target stays untargeted, a
 * ceiling stays a ceiling, and a range keeps its band width. Used by the energy
 * estimate, so that applying it never silently adds a bound you did not ask for.
 */
export function applyNumbers(goals: Goals, figures: Record<MacroKey, number>): Goals {
  const next = {} as Goals
  for (const key of MACRO_KEYS) {
    const goal = goals[key]
    const value = figures[key]
    switch (goalKind(goal)) {
      case 'min':
        next[key] = atLeast(value)
        break
      case 'max':
        next[key] = atMost(value)
        break
      case 'range': {
        // Keep the band's proportions, recentered on the new figure.
        const width = (goal.max! - goal.min!) / 2
        const center = (goal.max! + goal.min!) / 2
        const ratio = center > 0 ? width / center : 0.1
        next[key] = { min: Math.round(value * (1 - ratio)), max: Math.round(value * (1 + ratio)) }
        break
      }
      default:
        next[key] = NO_GOAL
    }
  }
  return next
}
