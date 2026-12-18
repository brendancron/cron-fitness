import type { Ingredient } from '../types'

/**
 * How a pantry item travels from the list to a meal, and what it is worth when
 * it lands.
 *
 * Kept out of the components so that both ends of the gesture — the row being
 * dragged and the list receiving it — agree on the protocol without importing
 * each other.
 */

/**
 * The drag payload: an ingredient id, under a type only this app writes.
 *
 * A private media type rather than plain text, so the meal's drop zone can tell
 * a pantry item from any other text dragged onto the page and decline the rest
 * instead of trying to look it up and silently doing nothing.
 */
export const INGREDIENT_MIME = 'application/x-macro-planner-ingredient'

/**
 * A sensible opening portion: one listed serving of whatever it is.
 *
 * Weighed things are the exception — a single gram or millilitre is not a
 * portion anyone means to add, so those fall back to the serving the label was
 * entered against, or 100 of them if even that is missing.
 */
export function defaultQuantity(ingredient: Ingredient): number {
  if (ingredient.servingUnit === 'g' || ingredient.servingUnit === 'ml') return ingredient.servingSize || 100
  return ingredient.servingSize || 1
}
