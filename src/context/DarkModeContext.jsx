import { createContext, useContext, useEffect, useState } from 'react'

const DarkModeContext = createContext()
const VALID_SEASONS = new Set(['winter', 'autumn', 'none'])

// Adjust these cutoffs anytime
const SNOW_END = new Date('2026-12-31T23:59:59')
const AUTUMN_END = new Date('2027-01-21T23:59:59') // 3 weeks after Dec 31

function getDefaultSeason() {
  const now = new Date()
  if (now <= SNOW_END) return 'winter'
  if (now <= AUTUMN_END) return 'autumn'
  return 'none'
}

function readStorage(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
}

export function DarkModeProvider({ children }) {
  const [dark, setDark] = useState(() => readStorage('theme') === 'dark')

  // 'winter' | 'autumn' | 'none'
  const [season, setSeasonState] = useState(() => {
    const saved = readStorage('season')
    if (saved && VALID_SEASONS.has(saved)) return saved
    return getDefaultSeason()
  })

  const setSeason = (next) => {
    const value = VALID_SEASONS.has(next) ? next : getDefaultSeason()
    writeStorage('season', value)
    setSeasonState(value)
  }

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    writeStorage('theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('season-winter', 'season-autumn')
    if (season === 'winter') root.classList.add('season-winter')
    if (season === 'autumn') root.classList.add('season-autumn')
  }, [season])

  return (
    <DarkModeContext.Provider value={[dark, setDark, season, setSeason]}>
      {children}
    </DarkModeContext.Provider>
  )
}

export function useDarkMode() {
  const [dark, setDark] = useContext(DarkModeContext)
  return [dark, setDark]
}

export function useSeason() {
  const [, , season, setSeason] = useContext(DarkModeContext)
  return { season, setSeason }
}
