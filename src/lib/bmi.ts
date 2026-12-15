/**
 * Body mass index: weight over height squared, and the bands the WHO puts
 * around it.
 *
 * The bands are a screening convention, not a diagnosis. BMI knows only two
 * numbers, so it cannot tell muscle from fat, and it takes no account of
 * build, age, sex or ancestry. Everything here stays descriptive — a band is
 * named, never scored, colored or ranked — because the figure does not carry
 * enough information to justify a verdict.
 */

export interface BmiBand {
  id: 'underweight' | 'healthy' | 'overweight' | 'obese'
  label: string
  /** Inclusive lower bound. */
  from: number
  /** Exclusive upper bound; Infinity for the last band. */
  to: number
}

export const BMI_BANDS: BmiBand[] = [
  { id: 'underweight', label: 'Underweight', from: 0, to: 18.5 },
  { id: 'healthy', label: 'Healthy weight', from: 18.5, to: 25 },
  { id: 'overweight', label: 'Overweight', from: 25, to: 30 },
  { id: 'obese', label: 'Obese', from: 30, to: Infinity },
]

/**
 * The drawn scale. It starts above zero and stops at 40 because the readable
 * span is the one people land in; values outside it are clamped to the ends
 * rather than squashing everything else to fit an outlier.
 */
export const BMI_SCALE = { min: 15, max: 40 } as const

export function bmiFrom(kg: number, heightCm: number): number | null {
  if (!(kg > 0) || !(heightCm > 0)) return null
  const metres = heightCm / 100
  return kg / (metres * metres)
}

export function bandFor(bmi: number): BmiBand {
  return BMI_BANDS.find((b) => bmi >= b.from && bmi < b.to) ?? BMI_BANDS[BMI_BANDS.length - 1]
}

/** Where a value sits on the drawn scale, 0–1, clamped to the ends. */
export function scalePosition(value: number): number {
  const { min, max } = BMI_SCALE
  return Math.min(1, Math.max(0, (value - min) / (max - min)))
}
