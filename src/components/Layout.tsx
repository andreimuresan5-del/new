import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-2 text-sm font-medium rounded-md whitespace-nowrap ${
    isActive ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'
  }`

export function Layout() {
  const { profile, signOut } = useAuth()
  const owner = profile?.role === 'owner'

  return (
    <div className="min-h-svh bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <nav className="-mx-1 flex gap-1 overflow-x-auto px-1">
            {owner && <NavLink to="/" end className={linkClass}>Acasă</NavLink>}
            {owner && <NavLink to="/banca" className={linkClass}>Bănci</NavLink>}
            {owner && <NavLink to="/alerte" className={linkClass}>Alerte</NavLink>}
            {owner && <NavLink to="/recomandari" className={linkClass}>Recomandări</NavLink>}
            {owner && <NavLink to="/rapoarte" className={linkClass}>Rapoarte</NavLink>}
            <NavLink to="/marketing" className={linkClass}>Marketing</NavLink>
            {owner && <NavLink to="/concurenta" className={linkClass}>Concurență</NavLink>}
            {owner && <NavLink to="/reguli" className={linkClass}>Reguli</NavLink>}
          </nav>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden text-sm text-gray-500 sm:inline">{profile?.name}</span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="text-sm font-medium text-gray-500 hover:text-gray-900"
            >
              Ieșire
            </button>
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
