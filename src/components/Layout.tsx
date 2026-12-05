import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'

// Pictograme desenate aici, nu aduse ca bibliotecă: sunt opt, și o bibliotecă
// de iconițe ar aduce mai mult cod decât tot restul navigației.
const ICOANE: Record<string, string> = {
  acasa: 'M3 10.5 12 3l9 7.5M5.5 9.5V20h13V9.5',
  banca: 'M3 9.5 12 4l9 5.5M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18',
  alerte: 'M12 3a6 6 0 0 0-6 6c0 5-2 6-2 6h16s-2-1-2-6a6 6 0 0 0-6-6ZM10 20a2 2 0 0 0 4 0',
  recomandari: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.7 1 1.5 1 2.5h6c0-1 .4-1.8 1-2.5A6 6 0 0 0 12 3Z',
  rapoarte: 'M7 3h7l5 5v13H7ZM14 3v5h5M10 12h6M10 16h6',
  reguli: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  marketing: 'M4 10v4h3l5 4V6l-5 4ZM16 9a4 4 0 0 1 0 6',
}

function Icoana({ nume }: { nume: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px] shrink-0"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICOANE[nume]} />
    </svg>
  )
}

const legatura = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-[var(--accent)] text-white'
      : 'text-[var(--text-2)] hover:bg-black/[0.04] hover:text-[var(--text)]'
  }`

export function Layout() {
  const { profile, signOut } = useAuth()
  const owner = profile?.role === 'owner'

  const meniu = owner
    ? [
        { to: '/', nume: 'Acasă', icoana: 'acasa', exact: true },
        { to: '/banca', nume: 'Bănci', icoana: 'banca' },
        { to: '/alerte', nume: 'Alerte', icoana: 'alerte' },
        { to: '/recomandari', nume: 'Recomandări', icoana: 'recomandari' },
        { to: '/rapoarte', nume: 'Rapoarte', icoana: 'rapoarte' },
        { to: '/reguli', nume: 'Reguli', icoana: 'reguli' },
      ]
    : [{ to: '/marketing', nume: 'Marketing', icoana: 'marketing' }]

  return (
    <div className="min-h-svh lg:flex">
      {/* Bara laterală, pe ecran mare */}
      <aside className="hidden w-60 shrink-0 border-r border-[var(--linie)] bg-[var(--card)] lg:flex lg:flex-col">
        <div className="px-5 py-5">
          <p className="text-sm font-semibold tracking-tight">Drunken Rat SRL</p>
          <p className="mt-0.5 text-xs text-[var(--text-3)]">Drunken Rat · Astur</p>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {meniu.map((m) => (
            <NavLink key={m.to} to={m.to} end={m.exact} className={legatura}>
              <Icoana nume={m.icoana} />
              {m.nume}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-[var(--linie)] px-5 py-4">
          <p className="text-sm font-medium">{profile?.name}</p>
          <NavLink to="/setare-parola" className="mt-1 block text-xs text-[var(--text-3)] hover:text-[var(--text)]">
            Schimbă parola
          </NavLink>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-1 text-xs font-medium text-[var(--text-3)] hover:text-[var(--text)]"
          >
            Ieșire
          </button>
        </div>
      </aside>

      {/* Bara de sus, pe telefon */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-[var(--linie)] bg-[var(--card)]/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm font-semibold tracking-tight">Drunken Rat SRL</p>
            <span className="flex items-center gap-3">
              <NavLink to="/setare-parola" className="text-xs font-medium text-[var(--text-3)] hover:text-[var(--text)]">
                Parolă
              </NavLink>
              <button
                type="button"
                onClick={() => void signOut()}
                className="text-xs font-medium text-[var(--text-3)] hover:text-[var(--text)]"
              >
                Ieșire
              </button>
            </span>
          </div>
          {/* Meniul nu încape pe telefon; umbra din dreapta arată că mai e. */}
          <div className="relative">
            <nav className="-mx-1 flex gap-1 overflow-x-auto px-4 pb-2">
              {meniu.map((m) => (
                <NavLink key={m.to} to={m.to} end={m.exact}
                  className={({ isActive }) =>
                    `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${
                      isActive ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-2)]'
                    }`
                  }>
                  {m.nume}
                </NavLink>
              ))}
            </nav>
            <span className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--card)] to-transparent" />
          </div>
        </header>

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
