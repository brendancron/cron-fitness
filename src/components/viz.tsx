import type { ReactNode } from 'react'
import type { MacroGoal, MacroKey, Macros } from '../types'
import {
  MACRO_LABELS,
  MACRO_UNITS,
  energySplit,
  describeGoal,
  goalKind,
  goalScale,
  statusForGoal,
  type GoalStatus,
} from '../lib/macros'
import { clamp, percent } from '../lib/format'
import { markStyle } from '../lib/palette'

/** Identity comes from the mark beside the text, never from coloring the text. */
export function Dot({ macro }: { macro: MacroKey }) {
  return <span className="dot" style={markStyle(macro)} aria-hidden="true" />
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8.5l3.2 3.2L13 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2.5l6 11H2l6-11z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8 6.6v3.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="11.6" r="0.9" fill="currentColor" />
    </svg>
  )
}

function DashIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

/** Status never rides on color alone: every pill ships an icon and a word. */
export function StatusPill({ status, children }: { status: GoalStatus; children?: ReactNode }) {
  const map = {
    met: { cls: 'status-good', icon: <CheckIcon />, text: 'Met' },
    over: { cls: 'status-over', icon: <AlertIcon />, text: 'Over' },
    short: { cls: 'status-under', icon: <DashIcon />, text: 'Short' },
    untracked: { cls: 'status-under', icon: <DashIcon />, text: 'No target' },
  } as const
  const entry = map[status]
  return (
    <span className={`status ${entry.cls}`}>
      {entry.icon}
      <span>{children ?? entry.text}</span>
    </span>
  )
}

/** The wording under a meter: what is left to do, in the bound's own terms. */
function footnote(value: number, goal: MacroGoal, unit: string, status: GoalStatus): string {
  if (status === 'over') return `${Math.round(value - goal.max!).toLocaleString()} ${unit} over the ceiling`
  if (status === 'short') return `${Math.round(goal.min! - value).toLocaleString()} ${unit} to go`
  if (goal.max !== null) return `${Math.round(goal.max - value).toLocaleString()} ${unit} of room left`
  return `${Math.round(value - goal.min!).toLocaleString()} ${unit} past the floor`
}

/**
 * Progress against one bound. The fill is the macro's own hue over a lighter
 * step of the same hue; anything past a ceiling is drawn in the critical status
 * color and labeled. A range also marks its floor inside the track, so "in
 * range" is visible rather than inferred.
 */
export function MacroMeter({ macro, value, goal }: { macro: MacroKey; value: number; goal: MacroGoal }) {
  const unit = MACRO_UNITS[macro]
  const status = statusForGoal(value, goal)
  const kind = goalKind(goal)
  const scale = goalScale(goal)

  if (kind === 'none' || scale === null) {
    // Nothing to measure against, so report the number and say so.
    return (
      <div style={markStyle(macro)}>
        <div className="meter-head">
          <span className="meter-name">
            <Dot macro={macro} />
            {MACRO_LABELS[macro]}
          </span>
          <span className="meter-values">
            <b>{Math.round(value).toLocaleString()}</b> {unit}
          </span>
        </div>
        <div className="meter-foot">
          <StatusPill status="untracked">Tracked, no target set</StatusPill>
        </div>
      </div>
    )
  }

  const filled = clamp((value / scale) * 100, 0, 100)
  const floorMark = kind === 'range' ? clamp((goal.min! / goal.max!) * 100, 0, 100) : null

  return (
    <div style={markStyle(macro)}>
      <div className="meter-head">
        <span className="meter-name">
          <Dot macro={macro} />
          {MACRO_LABELS[macro]}
        </span>
        <span className="meter-values">
          <b>{Math.round(value).toLocaleString()}</b> · {describeGoal(goal, unit)}
        </span>
      </div>
      <div
        className="meter-track"
        role="meter"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        /* Going over a ceiling must not push valuenow outside the range. */
        aria-valuemax={Math.max(Math.round(scale), Math.round(value))}
        aria-label={`${MACRO_LABELS[macro]}: ${Math.round(value)} ${unit}, ${describeGoal(goal, unit)}`}
      >
        <div className={`meter-fill${status === 'over' ? ' is-over' : ''}`} style={{ width: `${filled}%` }} />
        {floorMark !== null && (
          <span className="meter-threshold" style={{ left: `${floorMark}%` }} aria-hidden="true" />
        )}
      </div>
      <div className="meter-foot">
        <StatusPill status={status}>{footnote(value, goal, unit, status)}</StatusPill>
        <span className="spacer" />
        <span>{percent((value / scale) * 100)}</span>
      </div>
    </div>
  )
}

export function MacroTile({
  macro,
  value,
  goal,
  hero = false,
}: {
  macro: MacroKey
  /** Null when there is no figure to show, which prints a dash, never a zero. */
  value: number | null
  goal?: MacroGoal
  hero?: boolean
}) {
  const unit = MACRO_UNITS[macro]
  return (
    <div className="tile">
      <span className="tile-label">
        <Dot macro={macro} />
        {MACRO_LABELS[macro]}
      </span>
      <span className={hero ? 'hero' : 'tile-value'}>
        {value === null ? (
          <span style={{ color: 'var(--text-secondary)' }}>&mdash;</span>
        ) : (
          <>
            {Math.round(value).toLocaleString()}
            <span className={hero ? 'hero-unit' : 'unit'}>{unit}</span>
          </>
        )}
      </span>
      {goal && <span className="tile-delta">{describeGoal(goal, unit)}</span>}
    </div>
  )
}

/**
 * One day's energy split into protein / carbs / fat. A single whole cut into
 * parts, so it is a segmented bar with its share printed inside each block.
 */
export function EnergySplitBar({ macros }: { macros: Macros }) {
  const split = energySplit(macros)
  const parts: { key: MacroKey; value: number }[] = [
    { key: 'protein', value: split.protein },
    { key: 'carbs', value: split.carbs },
    { key: 'fat', value: split.fat },
  ]
  const total = parts.reduce((sum, p) => sum + p.value, 0)

  if (total <= 0) {
    return <p className="card-sub">Add food to see the energy split.</p>
  }

  return (
    <div>
      <div className="segbar" role="img" aria-label={parts.map((p) => `${MACRO_LABELS[p.key]} ${Math.round(p.value)}%`).join(', ')}>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <div
              key={p.key}
              className="segbar-part"
              style={{ ...markStyle(p.key), flexBasis: `${p.value}%`, flexGrow: p.value }}
              title={`${MACRO_LABELS[p.key]} — ${percent(p.value)} of energy`}
            >
              {p.value >= 9 ? percent(p.value) : ''}
            </div>
          ))}
      </div>
      <div className="legend">
        {parts.map((p) => (
          <span className="legend-item" key={p.key}>
            <Dot macro={p.key} />
            {MACRO_LABELS[p.key]}
          </span>
        ))}
      </div>
    </div>
  )
}

/** The table view every chart on the page falls back to. */
export function MacroTable({
  rows,
  totals,
  caption,
}: {
  rows: { label: string; macros: Macros; detail?: string }[]
  totals?: Macros
  caption: string
}) {
  return (
    <div className="table-wrap">
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col" className="num">Calories</th>
            <th scope="col" className="num">Protein</th>
            <th scope="col" className="num">Carbs</th>
            <th scope="col" className="num">Fat</th>
            <th scope="col" className="num">Fiber</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.label}-${index}`}>
              <td>
                <div className="row-title">{row.label}</div>
                {row.detail && <div className="row-meta">{row.detail}</div>}
              </td>
              <td className="num">{Math.round(row.macros.calories).toLocaleString()}</td>
              <td className="num">{Math.round(row.macros.protein)}</td>
              <td className="num">{Math.round(row.macros.carbs)}</td>
              <td className="num">{Math.round(row.macros.fat)}</td>
              <td className="num">{Math.round(row.macros.fiber)}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} style={{ color: 'var(--text-secondary)' }}>
                Nothing here yet.
              </td>
            </tr>
          )}
        </tbody>
        {totals && (
          <tfoot>
            <tr>
              <td>Total</td>
              <td className="num">{Math.round(totals.calories).toLocaleString()}</td>
              <td className="num">{Math.round(totals.protein)}</td>
              <td className="num">{Math.round(totals.carbs)}</td>
              <td className="num">{Math.round(totals.fat)}</td>
              <td className="num">{Math.round(totals.fiber)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
