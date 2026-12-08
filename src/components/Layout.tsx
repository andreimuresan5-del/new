import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { useAlerts, useLatestDaily, useRecommendations, useRaspunsuri } from '../features/cfo/api'

// Pictograme desenate aici, nu aduse ca bibliotecă: sunt nouă, și o bibliotecă
// de iconițe ar aduce mai mult cod decât toată navigația.
const ICOANE: Record<string, string> = {
  acasa: 'M3 10.5 12 3l9 7.5M5.5 9.5V20h13V9.5',
  vanzari: 'M4 19V9m5 10V5m5 14v-7m5 7V8',
  stocuri: 'M4 8l8-4 8 4-8 4ZM4 8v8l8 4 8-4V8M12 12v8',
  banca: 'M3 9.5 12 4l9 5.5M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18',
  furnizori: 'M3 7h10v8H3zM13 10h4l4 3v2h-8ZM7 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  rapoarte: 'M7 3h7l5 5v13H7ZM14 3v5h5M10 12h6M10 16h6',
  decizii: 'M4 7h10M4 12h7M4 17h5M15 15l2.5 2.5L22 13',
  maimult: 'M5 12h.01M12 12h.01M19 12h.01',
  marketing: 'M4 10v4h3l5 4V6l-5 4ZM16 9a4 4 0 0 1 0 6',
  reguli: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  tinte: 'M12 3v3m0 12v3M3 12h3m12 0h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  meniulzilei: 'M5 4v7a3 3 0 0 0 6 0V4M8 11v9M18 4c-1.5 1.5-2 3-2 5v3h3V4Zm1 8v8',
}

function Icoana({ nume, clasa = 'h-[18px] w-[18px]' }: { nume: string; clasa?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`${clasa} shrink-0`}
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICOANE[nume]} />
    </svg>
  )
}

interface Intrare { to: string; nume: string; scurt?: string; icoana: string; exact?: boolean }

// Sus, pe laptop: toate șapte.
const SUS: Intrare[] = [
  { to: '/', nume: 'Acasă', icoana: 'acasa', exact: true },
  { to: '/vanzari', nume: 'Vânzări', icoana: 'vanzari' },
  { to: '/meniul-zilei', nume: 'Meniul zilei', icoana: 'meniulzilei' },
  { to: '/stocuri', nume: 'Stocuri', icoana: 'stocuri' },
  { to: '/banca', nume: 'Bănci', icoana: 'banca' },
  { to: '/furnizori', nume: 'Furnizori', icoana: 'furnizori' },
  { to: '/rapoarte', nume: 'Rapoarte', icoana: 'rapoarte' },
  { to: '/decizii', nume: 'Decizii', icoana: 'decizii' },
]

// Jos, pe telefon: cinci. Șapte butoane pe o bară de telefon nu se nimeresc cu
// degetul. Rămân cele de zi cu zi; restul intră în „Mai mult".
const JOS: Intrare[] = [
  { to: '/', nume: 'Acasă', icoana: 'acasa', exact: true },
  { to: '/vanzari', nume: 'Vânzări', icoana: 'vanzari' },
  { to: '/banca', nume: 'Bănci', icoana: 'banca' },
  { to: '/decizii', nume: 'Decizii', icoana: 'decizii' },
  { to: '/mai-mult', nume: 'Mai mult', icoana: 'maimult' },
]

export const SUB_MAI_MULT: Intrare[] = [
  { to: '/meniul-zilei', nume: 'Meniul zilei', icoana: 'meniulzilei' },
  { to: '/stocuri', nume: 'Stocuri', icoana: 'stocuri' },
  { to: '/furnizori', nume: 'Furnizori', icoana: 'furnizori' },
  { to: '/rapoarte', nume: 'Rapoarte', icoana: 'rapoarte' },
  { to: '/tinte', nume: 'Ținte', icoana: 'tinte' },
  { to: '/reguli', nume: 'Reguli pentru agent', icoana: 'reguli' },
]

// Pe laptop, în „Mai mult" intră doar ce nu e deja în bara de sus. Lista se
// scade din SUS, ca să nu ajungă o pagină în două locuri când se mai adaugă un
// tab și cineva uită să o scoată de aici.
const IN_SUS = new Set(SUS.map((m) => m.to))
export const SUB_MAI_MULT_LAPTOP: Intrare[] = SUB_MAI_MULT.filter((m) => !IN_SUS.has(m.to))

// Meniul „Mai mult" din bara de sus. Se închide la Escape, la clic în afară și
// când se schimbă pagina — altfel rămâne deschis peste ecranul nou.
function MaiMultMeniu() {
  const [deschis, setDeschis] = useState(false)
  const cutie = useRef<HTMLDivElement>(null)
  const locatie = useLocation()

  useEffect(() => setDeschis(false), [locatie.pathname])

  useEffect(() => {
    if (!deschis) return
    function peClic(e: MouseEvent) {
      if (!cutie.current?.contains(e.target as Node)) setDeschis(false)
    }
    function peTasta(e: KeyboardEvent) {
      if (e.key === 'Escape') setDeschis(false)
    }
    document.addEventListener('mousedown', peClic)
    document.addEventListener('keydown', peTasta)
    return () => {
      document.removeEventListener('mousedown', peClic)
      document.removeEventListener('keydown', peTasta)
    }
  }, [deschis])

  const activ = SUB_MAI_MULT_LAPTOP.some((m) => locatie.pathname.startsWith(m.to))

  return (
    <div className="relative" ref={cutie}>
      <button
        type="button"
        onClick={() => setDeschis(!deschis)}
        aria-expanded={deschis}
        aria-haspopup="menu"
        className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
          activ
            ? 'bg-[var(--accent)] text-white'
            : 'text-[var(--text-2)] hover:bg-black/[0.04] hover:text-[var(--text)]'
        }`}
      >
        <Icoana nume="maimult" clasa="h-4 w-4" />
        Mai mult
      </button>

      {deschis && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-1 min-w-[220px] overflow-hidden rounded-[12px] border border-[var(--linie)] bg-[var(--card)] py-1 shadow-lg"
        >
          {SUB_MAI_MULT_LAPTOP.map((m) => (
            <NavLink
              key={m.to} to={m.to} role="menuitem"
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium ${
                  isActive ? 'bg-black/[0.05] text-[var(--text)]' : 'text-[var(--text-2)] hover:bg-black/[0.04] hover:text-[var(--text)]'
                }`
              }
            >
              <Icoana nume={m.icoana} clasa="h-4 w-4" />
              {m.nume}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

// Câte lucruri așteaptă un răspuns. Numărul stă pe „Decizii" în ambele bare:
// altfel o întrebare pusă de agent poate sta o săptămână nevăzută.
function useCateDeDecis(): number {
  const alerte = useAlerts(true)
  const recomandari = useRecommendations()
  const raport = useLatestDaily()
  const raspunsuri = useRaspunsuri(raport.data?.id)

  const intrebari = raport.data?.decisions ?? []
  const fara = intrebari.filter(
    (i) => !(raspunsuri.data ?? []).some((r) => r.question_id === i.id),
  ).length

  return (alerte.data ?? []).length
    + (recomandari.data ?? []).filter((r) => r.status === 'proposed').length
    + fara
}

function Numar({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <span className="ml-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--grav)] px-1 text-[11px] font-semibold leading-[18px] text-white">
      {n > 99 ? '99+' : n}
    </span>
  )
}

export function Layout() {
  const { profile, signOut } = useAuth()
  const owner = profile?.role === 'owner'
  const deDecis = useCateDeDecis()

  const sus = owner ? SUS : [{ to: '/marketing', nume: 'Marketing', icoana: 'marketing' }]
  const jos = owner ? JOS : [{ to: '/marketing', nume: 'Marketing', icoana: 'marketing' }]
  // O bară cu un singur buton, care duce unde ești deja, nu e navigație: e
  // mobilă. Bianca are doar Marketing, iar pagina ei își poartă titlul și
  // taburile proprii — bara de jos îi lua 96px din ecranul telefonului ca să
  // nu-i ofere nicio destinație. Regula e pe lungimea listei, nu pe rol: un
  // alt rol cu o singură pagină n-o să aibă nevoie de alt cod.
  const areNavigatie = sus.length > 1
  const areBaraDeJos = jos.length > 1

  return (
    <div className="min-h-svh">
      {/* Bara de sus */}
      <header className="sticky top-0 z-20 border-b border-[var(--linie)] bg-[var(--card)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">Drunken Rat SRL</p>
            <p className="hidden text-xs text-[var(--text-3)] md:block">Drunken Rat · Astur</p>
          </div>
          <span className="flex shrink-0 items-center gap-3">
            <span className="hidden text-xs text-[var(--text-3)] sm:inline">{profile?.name}</span>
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

        {/* Taburile, pe laptop */}
        {/* De la 768px în sus. Pe o fereastră de laptop lată de 900px încap
            toate taburile, iar înainte rămânea doar bara de telefon. Dacă nu
            încap pe un rând, se rup pe două — niciunul nu dispare tăiat. */}
        {areNavigatie && (
        <nav className="mx-auto hidden max-w-5xl flex-wrap gap-1 px-4 pb-2 sm:px-6 md:flex">
          {sus.map((m) => (
            <NavLink
              key={m.to} to={m.to} end={m.exact}
              className={({ isActive }) =>
                `flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-2)] hover:bg-black/[0.04] hover:text-[var(--text)]'
                }`
              }
            >
              <Icoana nume={m.icoana} clasa="h-4 w-4" />
              {m.nume}
              {m.to === '/decizii' && <Numar n={deDecis} />}
            </NavLink>
          ))}
          {owner && SUB_MAI_MULT_LAPTOP.length > 0 && <MaiMultMeniu />}
        </nav>
        )}
      </header>

      <main className="min-w-0"><Outlet /></main>

      {/* Bara de jos, pe telefon */}
      {areBaraDeJos && (
      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[var(--linie)] bg-[var(--card)] pb-[env(safe-area-inset-bottom)] md:hidden">
        {jos.map((m) => (
          <NavLink
            key={m.to} to={m.to} end={m.exact}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium ${
                isActive ? 'text-[var(--text)]' : 'text-[var(--text-3)]'
              }`
            }
          >
            <Icoana nume={m.icoana} clasa="h-[20px] w-[20px]" />
            <span className="flex items-center">
              {m.scurt ?? m.nume}
              {m.to === '/decizii' && <Numar n={deDecis} />}
            </span>
          </NavLink>
        ))}
      </nav>
      )}
    </div>
  )
}

// „Mai mult": ce n-a încăput în bara de jos.
export function MaiMultPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6">
      <h1 className="text-xl font-semibold tracking-tight">Mai mult</h1>
      <ul className="mt-5 space-y-2">
        {SUB_MAI_MULT.map((m) => (
          <li key={m.to}>
            <NavLink
              to={m.to}
              className="flex items-center gap-3 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5 text-sm font-medium transition-colors hover:border-[var(--linie-tare)]"
            >
              <Icoana nume={m.icoana} />
              {m.nume}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  )
}
