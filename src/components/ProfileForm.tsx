import { useState } from 'react'
import {
  ACTIVITY_LEVELS,
  FITNESS_FOCUSES,
  PROFILE_COLORS,
  type ActivityLevel,
  type Body,
  type FitnessFocus,
} from '../types'
import { FOCUS_LABELS, initialOf, type ProfileDraft } from '../lib/profiles'
import { ACTIVITY, SEX_LABELS, type Sex } from '../lib/tdee'
import { fromFeetInches, LB_PER_KG, toFeetInches } from '../lib/weight'
import { FocusIcon } from './FocusIcon'

/** Today, fixed at load — a date input's ceiling need not tick over at midnight. */
const TODAY = new Date().toISOString().slice(0, 10)

interface Props {
  draft: ProfileDraft
  onChange: (draft: ProfileDraft) => void
  /** Editing an existing profile hides the starting-weight field. */
  mode: 'create' | 'edit'
}

/**
 * The fields that describe a person. Shared by the create and edit flows so
 * the two never drift apart.
 */
export function ProfileFields({ draft, onChange, mode }: Props) {
  const [nameTouched, setNameTouched] = useState(false)
  const imperial = draft.units === 'imperial'
  const set = (patch: Partial<ProfileDraft>) => onChange({ ...draft, ...patch })
  const setBody = (patch: Partial<Body>) => set({ body: { ...draft.body, ...patch } })

  const feetInches = toFeetInches(draft.body.heightCm ?? 0)
  const setHeightPart = (part: 'feet' | 'inches', raw: string) => {
    const value = Math.max(0, Math.floor(Number(raw) || 0))
    const next = { ...feetInches, [part]: value }
    setBody({ heightCm: fromFeetInches(next.feet, next.inches) })
  }

  const shownWeight =
    draft.startWeightKg === null
      ? ''
      : String(Math.round(imperial ? draft.startWeightKg * LB_PER_KG : draft.startWeightKg))
  const setWeight = (raw: string) => {
    if (!raw.trim()) return set({ startWeightKg: null })
    const value = Number(raw) || 0
    set({ startWeightKg: imperial ? value / LB_PER_KG : value })
  }

  const toggleFocus = (focus: FitnessFocus) =>
    set({
      focuses: draft.focuses.includes(focus)
        ? draft.focuses.filter((f) => f !== focus)
        : [...draft.focuses, focus],
    })

  const nameMissing = nameTouched && !draft.name.trim()

  return (
    <>
      <div className="field">
        <label htmlFor="profile-name">Name</label>
        <input
          id="profile-name"
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          onBlur={() => setNameTouched(true)}
          placeholder="Brendan"
          autoComplete="off"
          aria-describedby={nameMissing ? 'profile-name-error' : undefined}
        />
        {nameMissing && (
          <span className="hint hint-error" id="profile-name-error">
            A name is needed — it becomes the letter in the circle.
          </span>
        )}
      </div>

      <fieldset className="field">
        <legend className="label">Color</legend>
        <div className="swatches">
          {PROFILE_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={`swatch profile-${color}${color === draft.color ? ' is-picked' : ''}`}
              aria-pressed={color === draft.color}
              aria-label={color}
              onClick={() => set({ color })}
            >
              <span aria-hidden="true">{initialOf(draft.name || '?')}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend className="label">What are you here to do?</legend>
        <div className="focus-grid">
          {FITNESS_FOCUSES.map((focus) => {
            const picked = draft.focuses.includes(focus)
            return (
              <button
                key={focus}
                type="button"
                className={`focus-chip${picked ? ' is-picked' : ''}`}
                aria-pressed={picked}
                onClick={() => toggleFocus(focus)}
              >
                <FocusIcon focus={focus} />
                <span>{FOCUS_LABELS[focus]}</span>
              </button>
            )
          })}
        </div>
        <span className="hint">Pick as many as apply, or none. Nothing is locked by this.</span>
      </fieldset>

      <div className="inline">
        <button type="button" className="chip" aria-pressed={!imperial} onClick={() => set({ units: 'metric' })}>
          kg / cm
        </button>
        <button type="button" className="chip" aria-pressed={imperial} onClick={() => set({ units: 'imperial' })}>
          lb / ft in
        </button>
      </div>

      <div className="field-row">
        <div className="field field-grow">
          <label htmlFor="profile-sex">Sex</label>
          <select id="profile-sex" value={draft.body.sex} onChange={(e) => setBody({ sex: e.target.value as Sex })}>
            {(Object.keys(SEX_LABELS) as Sex[]).map((key) => (
              <option key={key} value={key}>
                {SEX_LABELS[key]}
              </option>
            ))}
          </select>
        </div>

        <div className="field field-grow">
          <label htmlFor="profile-dob">Date of birth</label>
          <input
            id="profile-dob"
            type="date"
            max={TODAY}
            value={draft.body.dob ?? ''}
            onChange={(e) => setBody({ dob: e.target.value || null })}
          />
        </div>

        <div className={imperial ? 'field field-wide' : 'field'}>
          <label htmlFor="profile-height">Height</label>
          {imperial ? (
            <div className="unit-split">
              <input
                id="profile-height"
                type="number"
                min={0}
                value={feetInches.feet || ''}
                onChange={(e) => setHeightPart('feet', e.target.value)}
                aria-label="Height, feet"
              />
              <span aria-hidden="true">ft</span>
              <input
                id="profile-height-in"
                type="number"
                min={0}
                value={feetInches.inches || ''}
                onChange={(e) => setHeightPart('inches', e.target.value)}
                aria-label="Height, inches"
              />
              <span aria-hidden="true">in</span>
            </div>
          ) : (
            <>
              <input
                id="profile-height"
                type="number"
                min={0}
                value={draft.body.heightCm ? Math.round(draft.body.heightCm) : ''}
                onChange={(e) => setBody({ heightCm: Math.max(0, Number(e.target.value) || 0) })}
              />
              <span className="hint">cm</span>
            </>
          )}
        </div>

        <div className="field field-grow">
          <label htmlFor="profile-activity">Activity</label>
          <select
            id="profile-activity"
            value={draft.body.activity}
            onChange={(e) => setBody({ activity: e.target.value as ActivityLevel })}
          >
            {ACTIVITY_LEVELS.map((key) => (
              <option key={key} value={key}>
                {ACTIVITY[key].label} — {ACTIVITY[key].hint}
              </option>
            ))}
          </select>
          <span className="hint">Scales your maintenance estimate, and the calories a goal asks for</span>
        </div>

        {mode === 'create' && (
          <div className="field field-grow">
            <label htmlFor="profile-weight">Weight</label>
            <div className="field-inline">
              <input
                id="profile-weight"
                type="number"
                min={0}
                value={shownWeight}
                onChange={(e) => setWeight(e.target.value)}
              />
              <span aria-hidden="true">{imperial ? 'lb' : 'kg'}</span>
            </div>
            <span className="hint">Recorded as the first weigh-in. Leave blank to start empty.</span>
          </div>
        )}
      </div>
    </>
  )
}
