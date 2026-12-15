import { useEffect, useState } from 'react'

type Theme = 'system' | 'light' | 'dark'
const KEY = 'macro-planner:theme'

/**
 * Dark mode is a selected set of tokens, not an inverted one. The stamp on
 * <html> wins over the OS preference in both directions.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(KEY) as Theme) || 'system')

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    localStorage.setItem(KEY, theme)
  }, [theme])

  const order: Theme[] = ['system', 'light', 'dark']
  const labels: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' }

  return (
    <button
      type="button"
      className="btn btn-sm btn-ghost"
      onClick={() => setTheme(order[(order.indexOf(theme) + 1) % order.length])}
      aria-label={`Theme: ${labels[theme]}. Click to change.`}
    >
      {labels[theme]}
    </button>
  )
}
