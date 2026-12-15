import { useEffect, useRef, useState } from 'react'
import { useProfile, useStore } from '../state/useStore'
import { ageFrom, FOCUS_LABELS, initialOf } from '../lib/profiles'
import { formatWeight, latestEntry } from '../lib/weight'
import { listSentence } from '../lib/format'
import type { Profile } from '../types'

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

interface Props {
  onViewProfile: () => void
  onCreate: () => void
  onEdit: (id: string) => void
}

export function ProfileMenu({ onViewProfile, onCreate, onEdit }: Props) {
  const { state, dispatch } = useStore()
  const profile = useProfile()
  const [open, setOpen] = useState(false)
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

  const go = (fn: () => void) => {
    setOpen(false)
    fn()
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
          <button type="button" className="btn profile-view" onClick={() => go(onViewProfile)}>
            <Avatar profile={profile} size="sm" />
            View your profile
          </button>
          <p className="profile-pop-head">Switch to</p>
          {state.profiles.map((p) => (
            <div key={p.id} className={`profile-row${p.id === profile.id ? ' is-current' : ''}`}>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={p.id === profile.id}
                className="profile-pick"
                onClick={() => go(() => dispatch({ type: 'profile/setActive', id: p.id }))}
              >
                <Avatar profile={p} size="sm" />
                <span className="profile-pick-text">
                  <strong>{p.name}</strong>
                  {summarize(p) && <span className="hint">{summarize(p)}</span>}
                </span>
              </button>
              {/* Deleting lives on the edit page, next to what it would delete. */}
              <button type="button" className="btn btn-sm" onClick={() => go(() => onEdit(p.id))}>
                Edit
              </button>
            </div>
          ))}
          <button type="button" className="btn profile-new" onClick={() => go(onCreate)}>
            + New profile
          </button>
        </div>
      )}
    </div>
  )
}
