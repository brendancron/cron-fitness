import { useState } from 'react'
import { StoreProvider } from './state/store'
import { GoalsPage } from './pages/GoalsPage'
import { IngredientsPage } from './pages/IngredientsPage'
import { MealsPage } from './pages/MealsPage'
import { PlanPage } from './pages/PlanPage'
import { WeightPage } from './pages/WeightPage'
import { DataMenu } from './components/DataMenu'
import { ThemeToggle } from './components/ThemeToggle'

const TABS = [
  { id: 'goals', label: 'Goals', render: () => <GoalsPage /> },
  { id: 'ingredients', label: 'Ingredients', render: () => <IngredientsPage /> },
  { id: 'meals', label: 'Meals', render: () => <MealsPage /> },
  { id: 'plan', label: 'Plan', render: () => <PlanPage /> },
  { id: 'weight', label: 'Weight', render: () => <WeightPage /> },
] as const

type TabId = (typeof TABS)[number]['id']

export default function App() {
  const [tab, setTab] = useState<TabId>('plan')
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]

  return (
    <StoreProvider>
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
                onClick={() => setTab(t.id)}
                aria-current={t.id === tab ? 'page' : undefined}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <ThemeToggle />
          <DataMenu />
        </header>

        <main className="main">{active.render()}</main>
      </div>
    </StoreProvider>
  )
}
