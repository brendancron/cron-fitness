import type { ReactNode } from 'react'
import type { FitnessFocus } from '../types'

/**
 * One line-art glyph per focus, drawn on a 20x20 grid in `currentColor` so a
 * selected chip inverts cleanly. Each is paired with its label everywhere it
 * appears — the icon is a signpost, never the only way to read the option.
 */
const PATHS: Record<FitnessFocus, ReactNode> = {
  // A waistline drawing in.
  'lose-fat': (
    <>
      <path d="M7 3c0 3-3 4-3 7s3 4 3 7" />
      <path d="M13 3c0 3 3 4 3 7s-3 4-3 7" />
      <path d="M8.5 10h3" />
    </>
  ),
  // An arm flexed.
  'gain-muscle': (
    <>
      <path d="M3 13c2-5 5-7 8-7 3 0 4 2 4 4 0 3-2 4-2 4" />
      <path d="M3 13c3 2 6 3 10 1" />
      <path d="M12.5 10.5a2 2 0 100-4 2 2 0 000 4z" />
    </>
  ),
  // A barbell.
  'gain-strength': (
    <>
      <path d="M6 10h8" />
      <path d="M4.5 7v6M15.5 7v6" />
      <path d="M2.5 8.5v3M17.5 8.5v3" />
    </>
  ),
  // A pulse trace.
  'improve-endurance': (
    <>
      <path d="M2 10h3.5l2-4 3 8 2.5-4H18" />
    </>
  ),
  // A target.
  'get-in-shape': (
    <>
      <circle cx="10" cy="10" r="7" />
      <circle cx="10" cy="10" r="3" />
    </>
  ),
  // Holding the line.
  maintain: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M6.5 8.5h7M6.5 11.5h7" />
    </>
  ),
}

export function FocusIcon({ focus }: { focus: FitnessFocus }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[focus]}
    </svg>
  )
}
