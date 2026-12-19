// Cele șase casete fixe de pe Acasă.
//
// Fixe înseamnă: aceleași șase, în aceeași ordine, în fiecare zi. Nu vin din
// raportul agentului — vin din `cfo_metrics`, ultima valoare și comparația ei.
// Un tablou în care casetele se schimbă de la o zi la alta nu se citește din
// obișnuință, se citește din nou de fiecare dată.
//
// Componenta nu știe să calculeze nimic: primește gata socotit. Așa se poate
// vedea cum arată și cu date, și fără.

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Severity } from '../cfo/api'
import { scurtRon } from '../cfo/Casete'

export interface RandCaseta {
  // ce scrie pe rândul de comparație
  text: string
  // colorat doar când chiar e o stare; altfel rămâne text obișnuit
  stare?: Severity
}

export interface CasetaFixa {
  cheie: string
  eticheta: string
  valoare: string | null
  // ce se scrie când valoarea lipsește: de ce lipsește, nu „—"
  lipsa?: string
  randuri?: RandCaseta[]
  banda?: Severity
  to?: string
  // „învechit, ultima actualizare 06.12" când cifra a depășit ritmul ei. Cele
  // șase casete arată ultima valoare, oricât de veche — fără rândul ăsta, un
  // runway calculat acum două săptămâni se citește ca fiind de azi.
  invechit?: string | null
}

const SCRIS: Record<Severity, string> = {
  green: 'var(--bun-text)',
  yellow: 'var(--atentie-text)',
  red: 'var(--grav-text)',
}
const BANDA: Record<Severity, string> = {
  green: 'var(--bun)',
  yellow: 'var(--atentie)',
  red: 'var(--grav)',
}

export function Caseta({ c }: { c: CasetaFixa }) {
  const continut = (
    <>
        <p className="text-[13px] text-[var(--text-2)]">{c.eticheta}</p>

        {c.valoare != null ? (
          <p className="cifre mt-1.5 text-[32px] font-bold leading-none tracking-tight">
            {c.valoare}
          </p>
        ) : (
          <p className="mt-1.5 text-sm leading-snug text-[var(--text-3)]">
            {c.lipsa ?? 'Nu avem încă cifra.'}
          </p>
        )}

        {c.invechit && (
          <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--atentie-text)' }}>
            {c.invechit}
          </p>
        )}

        {(c.randuri ?? []).map((r, i) => (
          <p
            key={i}
            className={`cifre ${i === 0 ? 'mt-2' : 'mt-1'} text-sm ${r.stare ? 'font-semibold' : 'text-[var(--text-2)]'}`}
            style={r.stare ? { color: SCRIS[r.stare] } : undefined}
          >
            {r.text}
          </p>
        ))}
    </>
  )

  return (
    <li className="relative flex overflow-hidden rounded-[14px] border border-[var(--linie)] bg-[var(--card)] transition-colors hover:border-[var(--linie-tare)]">
      {c.banda && (
        <span
          aria-hidden
          className="absolute bottom-3.5 left-0 top-3.5 w-1 rounded-r"
          style={{ background: BANDA[c.banda] }}
        />
      )}
      {c.to
        ? <Link to={c.to} className="block w-full px-4 py-4 pl-5">{continut}</Link>
        : <div className="w-full px-4 py-4 pl-5">{continut}</div>}
    </li>
  )
}

export function CaseteFixe({ casete }: { casete: CasetaFixa[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {casete.map((c) => <Caseta key={c.cheie} c={c} />)}
    </ul>
  )
}

export interface DeFacut {
  cheie: string
  nivel: Severity
  titlu: string
  detaliu?: string
  // Unde se răspunde. Rândurile de aici nu au butoane — până pe 19 dec 2026
  // nici nu duceau undeva, așa că un click pe o întrebare nu făcea nimic și
  // părea că butonul „Da" e stricat. Acum rândul e un link către Decizii.
  to?: string
}

// Ce cere o reacție azi: alertele roșii deschise și deciziile fără răspuns.
// Maximum cinci. O listă mai lungă nu e o listă de făcut, e un raport.
export function DeFacutAzi({
  randuri, total, link,
}: {
  randuri: DeFacut[]
  total: number
  link: ReactNode
}) {
  if (randuri.length === 0) {
    return (
      <section className="mt-7">
        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
          De făcut azi
        </h2>
        <p className="mt-2.5 rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5 text-sm text-[var(--text-2)]">
          Nimic. Nicio alertă roșie, nicio decizie în așteptare.
        </p>
      </section>
    )
  }

  return (
    <section className="mt-7">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
        De făcut azi
      </h2>
      <ul className="mt-2.5 space-y-2">
        {randuri.map((r) => {
          const continut = (
            <>
              <span
                aria-hidden
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: BANDA[r.nivel] }}
              />
              <span className="min-w-0">
                <span className="block text-sm">{r.titlu}</span>
                {r.detaliu && (
                  <span className="mt-0.5 block text-sm text-[var(--text-2)]">{r.detaliu}</span>
                )}
              </span>
            </>
          )
          const clase = 'flex items-start gap-3 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5'
          return (
            <li key={r.cheie}>
              {r.to
                ? (
                  <Link to={r.to} className={`${clase} transition-colors hover:border-[var(--linie-tare)]`}>
                    {continut}
                  </Link>
                )
                : <div className={clase}>{continut}</div>}
            </li>
          )
        })}
      </ul>
      {total > randuri.length && (
        <p className="mt-2.5 text-sm text-[var(--text-2)]">
          Încă {total - randuri.length} în {link}.
        </p>
      )}
      {total <= randuri.length && <p className="mt-2.5 text-sm text-[var(--text-2)]">Toate în {link}.</p>}
    </section>
  )
}

// Helperii de scriere a cifrelor, ca să arate la fel peste tot.
export function lei(v: number | null | undefined): string | null {
  if (v == null || !Number.isFinite(v)) return null
  return `${scurtRon(v)} lei`
}
