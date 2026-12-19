import { createContext, useContext, useEffect, useState } from 'react'

const DarkModeContext = createContext()

export function DarkModeProvider({ children }) {
  const [dark, setDark] = useState(
    () => localStorage.getItem('theme') === 'dark'
  )
  // 'winter' | 'autumn' | 'none'
  const [season, setSeason] = useState(
    () => localStorage.getItem('season') || 'winter'
  )

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('season-winter', 'season-autumn')
    if (season === 'winter') root.classList.add('season-winter')
    if (season === 'autumn') root.classList.add('season-autumn')
    localStorage.setItem('season', season)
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
