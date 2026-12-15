import { useEffect, useRef, useState } from 'react'
import { useProfile, useStore } from '../state/useStore'
import { ageFrom, FOCUS_LABELS, initialOf, suggestColor } from '../lib/profiles'
import { formatWeight, latestEntry } from '../lib/weight'
import { listSentence } from '../lib/format'
import type { Profile } from '../types'
import { ProfileFields } from './ProfileForm'
import { draftFrom, emptyDraft, type ProfileDraft } from '../lib/profiles'

function Avatar({ profile, size }: { profile: Profile; size?: 'sm' }) {
  return (
    <span className={`avatar profile-${profile.color}${size === 'sm' ? ' avatar-sm' : ''}`} aria-hidden="true">
      {initialOf(profile.name)}
    </span>
  )
}

/** One-line summary under a name in the switcher. */
function summarize(profile: Profile): string {
  const bits: string[] = []
  const age = ageFrom(profile.body.dob)
  if (age !== null) bits.push(`${age}`)
  const latest = latestEntry(profile.weights)
  if (latest) bits.push(formatWeight(latest.kg, profile.units))
  if (profile.focuses.length > 0) {
    bits.push(listSentence(profile.focuses.map((f) => FOCUS_LABELS[f].toLowerCase())))
  }
  return bits.join(' · ')
}

export function ProfileMenu() {
  const { state, dispatch } = useStore()
  const profile = useProfile()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<ProfileDraft | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  // Close on an outside click or Escape, the way a menu is expected to behave.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const startCreate = () => {
    setEditingId(null)
    setDraft(emptyDraft(suggestColor(state.profiles), profile.units))
    setOpen(false)
  }

  const startEdit = (target: Profile) => {
    setEditingId(target.id)
    setDraft(draftFrom(target, null))
    setOpen(false)
  }

  const close = () => {
    setDraft(null)
    setEditingId(null)
  }

  const submit = () => {
    if (!draft || !draft.name.trim()) return
    if (editingId) {
      const target = state.profiles.find((p) => p.id === editingId)
      if (!target) return
      dispatch({
        type: 'profile/update',
        profile: {
          ...target,
          name: draft.name.trim(),
          color: draft.color,
          body: draft.body,
          focuses: draft.focuses,
          units: draft.units,
        },
      })
    } else {
      dispatch({
        type: 'profile/add',
        input: {
          name: draft.name,
          color: draft.color,
          body: draft.body,
          focuses: draft.focuses,
          units: draft.units,
        },
        startWeightKg: draft.startWeightKg ?? undefined,
      })
    }
    close()
  }

  const remove = (target: Profile) => {
    const ok = window.confirm(
      `Delete ${target.name}? Their goals, plans and ${target.weights.length} weigh-ins go with them. This cannot be undone.`,
    )
    if (ok) dispatch({ type: 'profile/remove', id: target.id })
  }

  return (
    <div className="profile-menu" ref={rootRef}>
      <button
        type="button"
        className="profile-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        title={`${profile.name} — switch profile`}
      >
        <Avatar profile={profile} />
        <span className="sr-only">{profile.name} — switch profile</span>
      </button>

      {open && (
        <div className="profile-pop" role="menu">
          <p className="profile-pop-head">Profiles</p>
          {state.profiles.map((p) => (
            <div key={p.id} className={`profile-row${p.id === profile.id ? ' is-current' : ''}`}>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={p.id === profile.id}
                className="profile-pick"
                onClick={() => {
                  dispatch({ type: 'profile/setActive', id: p.id })
                  setOpen(false)
                }}
              >
                <Avatar profile={p} size="sm" />
                <span className="profile-pick-text">
                  <strong>{p.name}</strong>
                  {summarize(p) && <span className="hint">{summarize(p)}</span>}
                </span>
              </button>
              <button type="button" className="btn btn-sm" onClick={() => startEdit(p)}>
                Edit
              </button>
              {state.profiles.length > 1 && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => remove(p)}
                  aria-label={`Delete ${p.name}`}
                >
                  Delete
                </button>
              )}
            </div>
          ))}
          <button type="button" className="btn profile-new" onClick={startCreate}>
            + New profile
          </button>
        </div>
      )}

      {draft && (
        <div className="modal-backdrop" role="presentation" onMouseDown={close}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-dialog-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <h2 id="profile-dialog-title">{editingId ? 'Edit profile' : 'New profile'}</h2>
            <p className="card-sub">
              Goals, plans and weigh-ins are kept per person. The pantry and meals are shared by
              everyone, so a food added once is there for all.
            </p>

            <ProfileFields draft={draft} onChange={setDraft} mode={editingId ? 'edit' : 'create'} />

            <div className="inline modal-actions">
              <button type="button" className="btn btn-primary" onClick={submit} disabled={!draft.name.trim()}>
                {editingId ? 'Save' : 'Create profile'}
              </button>
              <button type="button" className="btn" onClick={close}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
