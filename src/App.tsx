import { useState } from 'react'
import { StoreProvider } from './state/store'
import { GoalsPage } from './pages/GoalsPage'
import { IngredientsPage } from './pages/IngredientsPage'
import { MealsPage } from './pages/MealsPage'
import { PlanPage } from './pages/PlanPage'
import { WeightPage } from './pages/WeightPage'
import { DataMenu } from './components/DataMenu'
import { ThemeToggle } from './components/ThemeToggle'
import { ProfileMenu } from './components/ProfileMenu'
import { ProfilePage } from './components/ProfilePage'
import { useProfile, useStore } from './state/useStore'

const TABS = [
  { id: 'goals', label: 'Goals', render: () => <GoalsPage /> },
  { id: 'ingredients', label: 'Ingredients', render: () => <IngredientsPage /> },
  { id: 'meals', label: 'Meals', render: () => <MealsPage /> },
  { id: 'plan', label: 'Plan', render: () => <PlanPage /> },
  { id: 'weight', label: 'Weight', render: () => <WeightPage /> },
] as const

type TabId = (typeof TABS)[number]['id']

export default function App() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  )
}

/** Which profile the editor page is open on, if any. */
type Editor = { kind: 'create' } | { kind: 'edit'; id: string }

/** Nobody created yet means there is nothing to show but setup. */
function Root() {
  const { profile } = useStore()
  // Standalone and uncancellable: there is no app behind it to return to.
  if (!profile) return <ProfilePage variant="first-run" onClose={() => {}} />
  return <Shell />
}

function Shell() {
  const profile = useProfile()
  const [tab, setTab] = useState<TabId>('plan')
  const [editor, setEditor] = useState<Editor | null>(null)
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]

  const openTab = (id: TabId) => {
    setEditor(null)
    setTab(id)
  }

  return (
    <div className="app">
        <header className="topbar">
          <div className="brand">
            <strong>Macro Planner</strong>
            <span>Goals first, food second</span>
          </div>

          <nav className="nav" aria-label="Sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => openTab(t.id)}
                aria-current={t.id === tab && !editor ? 'page' : undefined}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <ThemeToggle />
          <DataMenu />
          <ProfileMenu
            onCreate={() => setEditor({ kind: 'create' })}
            onEdit={(id) => setEditor({ kind: 'edit', id })}
          />
        </header>

        {/*
          Keyed by profile: switching people throws away page-local state, so a
          half-typed weigh-in or a what-if calorie figure never carries across.
        */}
        <main className="main" key={editor ? 'editor' : profile.id}>
          {editor ? (
            <ProfilePage
              variant={editor.kind}
              profileId={editor.kind === 'edit' ? editor.id : undefined}
              onClose={() => setEditor(null)}
            />
          ) : (
            active.render()
          )}
        </main>
    </div>
  )
}
