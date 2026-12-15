import { useMemo, useRef, useState } from 'react'
import type { UnitSystem } from '../types'
import { DAY_MS, formatDateTime, LOCALE, toDisplay, weightUnit, type TrendPoint } from '../lib/weight'

const WIDTH = 720
const HEIGHT = 280
const PAD = { top: 14, right: 18, bottom: 30, left: 46 }

const PLOT_W = WIDTH - PAD.left - PAD.right
const PLOT_H = HEIGHT - PAD.top - PAD.bottom

/** Round axis bounds outward to a clean step, so ticks are readable numbers. */
function niceScale(min: number, max: number, targetTicks = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { lo: 0, hi: 1, step: 1 }
  if (max - min < 1e-6) {
    // A single value (or all identical): give it breathing room either side.
    return { lo: min - 1, hi: max + 1, step: 0.5 }
  }
  const raw = (max - min) / targetTicks
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? 10 * magnitude
  return { lo: Math.floor(min / step) * step, hi: Math.ceil(max / step) * step, step }
}

function ticksBetween(lo: number, hi: number, step: number): number[] {
  const out: number[] = []
  // Guard against a pathological step producing an unbounded loop.
  for (let v = lo, i = 0; v <= hi + step / 1000 && i < 50; v += step, i++) out.push(Number(v.toFixed(6)))
  return out
}

/** Date ticks that land on sensible spacing for the span on screen. */
function timeTicks(lo: number, hi: number): number[] {
  const span = hi - lo
  const stepDays = span > 180 * DAY_MS ? 30 : span > 60 * DAY_MS ? 14 : span > 21 * DAY_MS ? 7 : 1
  const step = stepDays * DAY_MS
  const out: number[] = []
  for (let t = hi, i = 0; t >= lo && i < 40; t -= step, i++) out.unshift(t)
  return out
}

interface Props {
  points: TrendPoint[]
  units: UnitSystem
  windowDays: number
}

/**
 * Weight over time: the raw weigh-ins as dots on a faint connector, and the
 * trailing average as the solid line. Day-to-day bodyweight is mostly water, so
 * the average is the line that answers "which way am I going".
 */
export function WeightChart({ points, units, windowDays }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)

  const unit = weightUnit(units)

  const scales = useMemo(() => {
    const values = points.flatMap((p) => [toDisplay(p.kg, units), toDisplay(p.average, units)])
    const { lo, hi, step } = niceScale(Math.min(...values), Math.max(...values))
    const times = points.map((p) => p.time)
    let tLo = Math.min(...times)
    let tHi = Math.max(...times)
    if (tHi - tLo < DAY_MS) {
      // One reading, or several on one day: center them on a visible span.
      tLo -= DAY_MS
      tHi += DAY_MS
    }
    return {
      lo,
      hi,
      step,
      tLo,
      tHi,
      x: (t: number) => PAD.left + ((t - tLo) / (tHi - tLo)) * PLOT_W,
      y: (v: number) => PAD.top + PLOT_H - ((v - lo) / (hi - lo)) * PLOT_H,
    }
  }, [points, units])

  if (points.length === 0) return null

  const line = (accessor: (p: TrendPoint) => number) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'}${scales.x(p.time).toFixed(2)},${scales.y(accessor(p)).toFixed(2)}`).join(' ')

  const rawPath = line((p) => toDisplay(p.kg, units))
  const trendPath = line((p) => toDisplay(p.average, units))

  /** Nearest reading to the pointer, in chart coordinates. */
  function handleMove(event: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current
    if (!svg) return
    const box = svg.getBoundingClientRect()
    const chartX = ((event.clientX - box.left) / box.width) * WIDTH
    let best = 0
    let bestDistance = Infinity
    points.forEach((p, i) => {
      const distance = Math.abs(scales.x(p.time) - chartX)
      if (distance < bestDistance) {
        bestDistance = distance
        best = i
      }
    })
    setHoverIndex(best)
  }

  const hovered = hoverIndex === null ? null : points[hoverIndex]
  const hoverX = hovered ? scales.x(hovered.time) : 0
  // Flip the tooltip to the left of the crosshair near the right edge.
  const tooltipLeft = (hoverX / WIDTH) * 100 > 62

  return (
    <div className="chart">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="chart-svg"
        role="img"
        aria-label={`Weight over time: ${points.length} readings, from ${toDisplay(points[0].kg, units).toFixed(1)} to ${toDisplay(points[points.length - 1].kg, units).toFixed(1)} ${unit}. The table below lists every reading.`}
        onPointerMove={handleMove}
        onPointerLeave={() => setHoverIndex(null)}
      >
        {ticksBetween(scales.lo, scales.hi, scales.step).map((value) => (
          <g key={value}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={scales.y(value)}
              y2={scales.y(value)}
              className="chart-grid"
            />
            <text x={PAD.left - 8} y={scales.y(value)} className="chart-tick chart-tick-y">
              {value.toFixed(scales.step < 1 ? 1 : 0)}
            </text>
          </g>
        ))}

        {timeTicks(scales.tLo, scales.tHi).map((t) => (
          <text key={t} x={scales.x(t)} y={HEIGHT - 10} className="chart-tick chart-tick-x">
            {new Date(t).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' })}
          </text>
        ))}

        <line
          x1={PAD.left}
          x2={WIDTH - PAD.right}
          y1={PAD.top + PLOT_H}
          y2={PAD.top + PLOT_H}
          className="chart-axis"
        />

        {hovered && (
          <line x1={hoverX} x2={hoverX} y1={PAD.top} y2={PAD.top + PLOT_H} className="chart-crosshair" />
        )}

        <path d={rawPath} className="chart-line chart-line-raw" />
        <path d={trendPath} className="chart-line chart-line-trend" />

        {points.map((p, i) => (
          <circle
            key={p.entry.id}
            cx={scales.x(p.time)}
            cy={scales.y(toDisplay(p.kg, units))}
            r={i === hoverIndex ? 5.5 : 4}
            className="chart-dot"
          />
        ))}
      </svg>

      {hovered && (
        <div
          className="chart-tooltip"
          style={{ left: `${(hoverX / WIDTH) * 100}%`, transform: tooltipLeft ? 'translate(-100%, 0)' : 'none' }}
        >
          <div className="chart-tooltip-date">{formatDateTime(hovered.entry.at)}</div>
          <div className="chart-tooltip-row">
            <span className="dot" style={{ ['--mark' as string]: 'var(--series-1)' }} />
            Weight
            <b>
              {toDisplay(hovered.kg, units).toFixed(1)} {unit}
            </b>
          </div>
          <div className="chart-tooltip-row">
            <span className="dot" style={{ ['--mark' as string]: 'var(--series-2)' }} />
            {windowDays}-day average
            <b>
              {toDisplay(hovered.average, units).toFixed(1)} {unit}
            </b>
          </div>
          {hovered.entry.note && <div className="chart-tooltip-note">{hovered.entry.note}</div>}
        </div>
      )}

      <div className="legend">
        <span className="legend-item">
          <span className="dot" style={{ ['--mark' as string]: 'var(--series-1)' }} aria-hidden="true" />
          Each weigh-in
        </span>
        <span className="legend-item">
          <span className="legend-line" aria-hidden="true" />
          {windowDays}-day average
        </span>
      </div>
    </div>
  )
}
