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
  { to: '/about',   label: 'About'   },
]

export default function Navbar() {
  const { pathname } = useLocation()
  const navigate     = useNavigate()
  const [dark, setDark] = useDarkMode()
  const { season, setSeason } = useSeason()
  const [open, setOpen] = useState(false)

  const navGradient =
    season === 'winter'
      ? 'linear-gradient(90deg, rgba(11, 30, 46, 0.92), rgba(22, 60, 48, 0.92))'
      : season === 'autumn'
        ? 'linear-gradient(90deg, rgba(67, 20, 7, 0.92), rgba(154, 52, 18, 0.92))'
        : 'linear-gradient(90deg, #1a3618, #2e5e25)'

  const [auth, setAuth] = useState({
    token: localStorage.getItem('token'),
    role: localStorage.getItem('role')
  })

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
    <nav
      ref={navRef}
      className="sticky top-0 z-50 shadow-md backdrop-blur-md"
      style={{ background: navGradient }}
    >
      <div className="max-w-screen-2xl mx-auto px-6 flex items-center justify-between h-16">

        <Link to="/" className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="Green Atlas Logo"
            className="h-10 w-10 object-contain"
          />
          <span
            className="font-display text-lg font-semibold tracking-wide transition-all duration-500"
            style={
              season === 'winter'
                ? {
                    background: 'linear-gradient(180deg, #ffffff 0%, #dbeafe 65%, #93c5fd 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    filter: 'drop-shadow(0 0 8px rgba(186, 230, 253, 0.55))',
                  }
                : season === 'autumn'
                  ? {
                      background: 'linear-gradient(180deg, #fef3c7 0%, #fbbf24 55%, #ea580c 100%)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      filter: 'drop-shadow(0 0 8px rgba(245, 158, 11, 0.45))',
                    }
                  : {
                      color: '#ffffff',
                    }
            }
          >
            Green Atlas
          </span>
        </Link>

        <ul className="hidden md:flex items-center gap-1">
          {links.map(({ to, label }) => (
            <li key={to}>
              <Link
                to={to}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  pathname === to
                    ? 'bg-white/20 text-white'
                    : 'text-green-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg p-1 bg-white/5 border border-white/10">
            <button
              onClick={() => setDark(!dark)}
              className="p-1.5 rounded-md text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={dark ? 'Light mode' : 'Dark mode'}
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <span className="w-px h-4 bg-white/15" />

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
            <Link
              to="/admin"
              className="hidden md:block text-sm px-3 py-1.5 rounded-lg font-medium text-green-100 hover:bg-white/10 transition-colors"
            >
              Admin
            </Link>
          )}

          <button
            onClick={handleAuth}
            className="hidden md:block btn-primary text-sm !py-1.5"
          >
            {isLoggedIn ? 'Logout' : 'Login'}
          </button>

          <button
            onClick={() => setOpen(!open)}
            className="md:hidden p-2 text-white"
            aria-label="Menu"
          >
            {open ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <div
          className="md:hidden px-4 pb-4 space-y-1 backdrop-blur-md"
          style={{ background: navGradient }}
        >
          {links.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-white/10 text-sm"
              style={{ color: '#ffffff', fontWeight: 500 }}
            >
              {label}
            </Link>
          ))}
          {isLoggedIn && role === 'admin' && (
            <Link
              to="/admin"
              onClick={() => setOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-white/10 text-sm"
              style={{ color: '#ffffff', fontWeight: 500 }}
            >
              Admin Panel
            </Link>
          )}
          <button
            onClick={() => {
              handleAuth()
              setOpen(false)
            }}
            className="block w-full text-left mt-2 btn-primary text-sm text-center"
          >
            {isLoggedIn ? 'Logout' : 'Login'}
          </button>
        </div>
      )}
    </nav>
  )
}
