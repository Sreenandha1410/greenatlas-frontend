import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useDarkMode, useSeason } from '../context/DarkModeContext'
import { useState, useEffect, useRef } from 'react'
import { Sun, Moon, Snowflake, Leaf } from 'lucide-react'

const links = [
  { to: '/',        label: 'Home'    },
  { to: '/trees',   label: 'Trees'   },
  { to: '/species', label: 'Species' },
  { to: '/areas',   label: 'Areas'   },
  { to: '/map',     label: 'Map'     },
  { to: '/gallery', label: 'Gallery' },
  { to: '/about', label: 'About' },
]

export default function Navbar() {
  const { pathname } = useLocation()
  const navigate     = useNavigate()
  const [dark, setDark] = useDarkMode()
  const { season, setSeason } = useSeason()
  const [open, setOpen] = useState(false)

  const { season, setSeason, effectsEnabled, setEffectsEnabled } = useSeason()

  const navGradient =
    season === 'winter'
      ? 'linear-gradient(90deg, #0f2a3d, #1f4d3a)'
      : season === 'autumn'
        ? 'linear-gradient(90deg, #431407, #9a3412)'
        : 'linear-gradient(90deg, #1a3618, #2e5e25)'

  const [auth, setAuth] = useState({
    token: localStorage.getItem('token'),
    role: localStorage.getItem('role')
  })

  // Sync auth state whenever navigating or when localStorage changes
  useEffect(() => {
    const syncAuth = () => {
      setAuth({
        token: localStorage.getItem('token'),
        role: localStorage.getItem('role')
      })
    }
    syncAuth()
    window.addEventListener('storage', syncAuth)
    return () => window.removeEventListener('storage', syncAuth)
  }, [pathname])

  const navRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [open])

  const isLoggedIn = !!auth.token
  const role       = auth.role

  const handleAuth = () => {
    if (isLoggedIn) {
      localStorage.removeItem('token')
      localStorage.removeItem('role')
      setAuth({ token: null, role: null })
      navigate('/')
    } else {
      navigate('/login')
    }
  }

  return (
        <nav ref={navRef} className="sticky top-0 z-50 shadow-md"
      style={{ background: 'linear-gradient(90deg, #1a3618, #2e5e25)' }}>
      <div className="max-w-screen-2xl mx-auto px-6 flex items-center justify-between h-16">

        <Link to="/" className="flex items-center gap-2.5">
           <img
             src="/logo.png"
             alt="Green Atlas Logo"
             className="h-10 w-10 object-contain"
           />

          <span className="font-display text-white text-lg font-semibold tracking-wide">
             Green Atlas
          </span>
        </Link>

        <ul className="hidden md:flex items-center gap-1">
          {links.map(({ to, label }) => (
            <li key={to}>
              <Link to={to}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
                  ${pathname === to
                    ? 'bg-white/20 text-white'
                    : 'text-green-100 hover:bg-white/10 hover:text-white'}`}>
                {label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1 rounded-lg p-1 bg-white/5 border border-white/10">
          {/* Light / Dark toggle */}
          <button
            onClick={() => setDark(!dark)}
            className="p-1.5 rounded-md text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={dark ? 'Light mode' : 'Dark mode'}
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        
          <span className="w-px h-4 bg-white/15" />
        
          {/* Winter / Snow toggle */}
          <button
            onClick={() => setSeason(season === 'winter' ? 'none' : 'winter')}
            className={`p-1.5 rounded-md transition-colors ${
              season === 'winter'
                ? 'bg-white/20 text-white'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            aria-label="Toggle winter theme"
            title={season === 'winter' ? 'Turn off winter theme' : 'Winter theme'}
          >
            <Snowflake className="w-4 h-4" />
          </button>
        
          {/* Autumn / Leaves toggle */}
          <button
            onClick={() => setSeason(season === 'autumn' ? 'none' : 'autumn')}
            className={`p-1.5 rounded-md transition-colors ${
              season === 'autumn'
                ? 'bg-white/20 text-white'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
            aria-label="Toggle autumn theme"
            title={season === 'autumn' ? 'Turn off autumn theme' : 'Autumn theme'}
          >
            <Leaf className="w-4 h-4" />
          </button>
        </div>

          {isLoggedIn && role === 'admin' && (
            <Link to="/admin"
              className="hidden md:block text-sm px-3 py-1.5 rounded-lg font-medium
                         text-green-100 hover:bg-white/10 transition-colors">
              Admin
            </Link>
          )}

          <button onClick={handleAuth}
            className="hidden md:block btn-primary text-sm !py-1.5">
            {isLoggedIn ? 'Logout' : 'Login'}
          </button>

          <button onClick={() => setOpen(!open)}
            className="md:hidden p-2 text-white" aria-label="Menu">
            {open ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <div className="md:hidden px-4 pb-4 space-y-1"
          style={{ background: '#1a3618' }}>
          {links.map(({ to, label }) => (
            <Link key={to} to={to} onClick={() => setOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-white/10 text-sm"
              style={{ color: '#ffffff', fontWeight: 500 }}>
              {label}
            </Link>
          ))}
          {isLoggedIn && role === 'admin' && (
            <Link to="/admin" onClick={() => setOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-white/10 text-sm"
              style={{ color: '#ffffff', fontWeight: 500 }}>
              Admin Panel
            </Link>
          )}
          <button onClick={() => { handleAuth(); setOpen(false); }}
            className="block w-full text-left mt-2 btn-primary text-sm text-center">
            {isLoggedIn ? 'Logout' : 'Login'}
          </button>
        </div>
      )}

      {/* Theme Modal */}
  {/* {showThemeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200]"
             onClick={() => setShowThemeModal(false)}>
          <div className="bg-white dark:bg-gray-900 rounded-2xl p-6 shadow-2xl w-72"
               onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-5">
              Choose theme
            </h3>
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                  Appearance
                </p>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="radio" name="theme" value="light"
                      checked={!dark} onChange={() => setDark(false)}
                      className="w-4 h-4 accent-green-600" />
                    <span className="text-gray-800 dark:text-gray-200 text-sm">Light</span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="radio" name="theme" value="dark"
                      checked={dark} onChange={() => setDark(true)}
                      className="w-4 h-4 accent-green-600" />
                    <span className="text-gray-800 dark:text-gray-200 text-sm">Dark</span>
                  </label>
                </div>
              </div>
            
              <div className="pt-3 border-t border-gray-200 dark:border-gray-700">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                  Season
                </p>
                <div className="space-y-2">
                  {[
                    { value: 'winter', label: '❄️ Winter (Christmas)' },
                    { value: 'autumn', label: '🍂 Autumn' },
                    { value: 'none',   label: '🌿 Classic' },
                  ].map((opt) => (
                    <label key={opt.value} className="flex items-center gap-3 cursor-pointer">
                      <input type="radio" name="season" value={opt.value}
                        checked={season === opt.value}
                        onChange={() => setSeason(opt.value)}
                        className="w-4 h-4 accent-green-600" />
                      <span className="text-gray-800 dark:text-gray-200 text-sm">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            
              <label className="flex items-center justify-between pt-3 border-t border-gray-200 dark:border-gray-700 cursor-pointer">
                <span className="text-gray-800 dark:text-gray-200 text-sm">
                  Live falling effects
                </span>
                <input
                  type="checkbox"
                  checked={effectsEnabled}
                  onChange={(e) => setEffectsEnabled(e.target.checked)}
                  className="w-4 h-4 accent-green-600"
                />
              </label>
            </div>
            <div className="flex justify-end mt-6">
              <button onClick={() => setShowThemeModal(false)}
                className="px-4 py-2 text-green-700 font-semibold hover:bg-green-50 rounded-lg transition-colors">
                OK
              </button>
            </div>
          </div>
        </div>
      )} */}
    </nav>
  )
}
