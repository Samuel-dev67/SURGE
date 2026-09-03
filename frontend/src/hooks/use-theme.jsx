import * as React from 'react'

const ThemeContext = React.createContext(undefined)
const STORAGE_KEY = 'studygen-theme'

function getSystemTheme() {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function resolveTheme(theme) {
  return theme === 'system' ? getSystemTheme() : theme
}

function applyTheme(resolved) {
  document.documentElement.classList.toggle('dark', resolved === 'dark')
}

/**
 * Theme preference — 'light' | 'dark' | 'system' — persisted to
 * localStorage so it survives reloads. Once Settings (later sprint) wires
 * up `profiles.theme_pref`, this becomes the local cache in front of that
 * server value rather than the source of truth, but the localStorage key
 * stays as the pre-auth / offline-first fallback.
 */
export function ThemeProvider({ children }) {
  const [theme, setThemeState] = React.useState(() => {
    if (typeof window === 'undefined') return 'system'
    return localStorage.getItem(STORAGE_KEY) || 'system'
  })

  const [resolvedTheme, setResolvedTheme] = React.useState(() => resolveTheme(theme))

  // Apply on mount and whenever the preference changes.
  React.useEffect(() => {
    const resolved = resolveTheme(theme)
    setResolvedTheme(resolved)
    applyTheme(resolved)
    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])

  // Track OS changes live while preference is 'system'.
  React.useEffect(() => {
    if (theme !== 'system') return
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = () => {
      const resolved = getSystemTheme()
      setResolvedTheme(resolved)
      applyTheme(resolved)
    }
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [theme])

  const setTheme = React.useCallback((next) => setThemeState(next), [])

  const toggleTheme = React.useCallback(() => {
    setThemeState((prev) => {
      const current = resolveTheme(prev)
      return current === 'dark' ? 'light' : 'dark'
    })
  }, [])

  const value = React.useMemo(
    () => ({ theme, resolvedTheme, setTheme, toggleTheme }),
    [theme, resolvedTheme, toggleTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider')
  return ctx
}
