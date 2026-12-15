import { useId, useState } from 'react'
import { bandFor, BMI_BANDS, BMI_SCALE, scalePosition } from '../lib/bmi'

/** Boundaries worth printing under the track. */
const TICKS = [18.5, 25, 30]

/**
 * BMI on a named scale.
 *
 * Deliberately not a severity meter. The usual meter fills accent → warning →
 * danger, which here would turn two numbers into a health verdict — the very
 * reading the note underneath tells you not to take. So every band is the same
 * neutral tone, separated by the surface rather than by hue, and only the
 * marker carries the accent. The band is named in text, so nothing is encoded
 * by color alone.
 *
 * A single ramp would be just as wrong: it reads as "more is worse", and the
 * risk BMI stands in for is not monotonic — the low end is not the safe end.
 */
export function BmiGauge({ bmi }: { bmi: number }) {
  const band = bandFor(bmi)
  // Hover alone would hide this on a phone and from the keyboard, so the
  // trigger is a real button: tap or focus opens it too, and the text stays
  // in the accessibility tree where `aria-describedby` can reach it.
  const caveatId = useId()
  const [showCaveat, setShowCaveat] = useState(false)
  const { min, max } = BMI_SCALE
  const span = max - min
  const left = scalePosition(bmi) * 100

  return (
    <div className="bmi">
      {/*
        The title lives here rather than in the card so the caveat can sit
        beside it and still travel with the gauge wherever it is placed.
      */}
      <div className="bmi-title">
        <h3>Body mass index</h3>
        <span className="bmi-info">
          <button
            type="button"
            className="bmi-info-trigger"
            aria-expanded={showCaveat}
            aria-describedby={caveatId}
            onClick={() => setShowCaveat((v) => !v)}
          >
            {/*
              Drawn rather than typed: a text "i" centres by font metrics, and
              an italic one carries a slant and uneven side bearings, so it sat
              left of the circle it was supposed to be inside.
            */}
            <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <circle cx="10" cy="5.6" r="1.25" fill="currentColor" />
              <path
                d="M10 9.2v5.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="sr-only">What BMI does and does not tell you</span>
          </button>

          <span
            role="tooltip"
            id={caveatId}
            className={`bmi-caveat${showCaveat ? ' is-open' : ''}`}
          >
            BMI is a rough screening figure, not a measure of health. It knows only your height
            and your weight, so it cannot tell muscle from fat and takes no account of build,
            age, sex or ancestry — muscular people routinely read high while carrying very
            little fat. Treat it as one crude guideline among many rather than a verdict, and
            talk to a clinician before acting on it.
          </span>
        </span>
      </div>

      <div className="bmi-head">
        <span className="bmi-value">{bmi.toFixed(1)}</span>
        <span className="bmi-band">{band.label}</span>
      </div>

      <div
        className="bmi-track"
        role="img"
        aria-label={`Body mass index ${bmi.toFixed(1)}, in the ${band.label.toLowerCase()} range on a scale from ${min} to ${max}.`}
      >
        {BMI_BANDS.map((b) => {
          const from = Math.max(b.from, min)
          const to = Math.min(b.to, max)
          return (
            <span
              key={b.id}
              className={`bmi-segment${b.id === band.id ? ' is-current' : ''}`}
              style={{ width: `${((to - from) / span) * 100}%` }}
            />
          )
        })}

        <span className="bmi-marker" style={{ left: `${left}%` }} aria-hidden="true" />
      </div>

      <div className="bmi-ticks" aria-hidden="true">
        {TICKS.map((t) => (
          <span key={t} className="bmi-tick" style={{ left: `${scalePosition(t) * 100}%` }}>
            {t}
          </span>
        ))}
      </div>

      {/*
        Each name sits over the middle of the band it names, not spread evenly
        across the row — evenly spaced put "Healthy weight" beside a band it
        does not describe. The outer two anchor to the ends so they cannot
        overflow the track.
      */}
      <div className="bmi-legend" aria-hidden="true">
        {BMI_BANDS.map((b, i) => {
          const from = Math.max(b.from, min)
          const to = Math.min(b.to, max)
          const mid = scalePosition((from + to) / 2) * 100
          const first = i === 0
          const last = i === BMI_BANDS.length - 1
          return (
            <span
              key={b.id}
              className={b.id === band.id ? 'is-current' : undefined}
              style={
                first
                  ? { left: 0 }
                  : last
                    ? { right: 0 }
                    : { left: `${mid}%`, transform: 'translateX(-50%)' }
              }
            >
              {b.label}
            </span>
          )
        })}
      </div>
    </div>
  )
}
