// Un tab de subiect: Vânzări, Stocuri, Bănci & cash, Furnizori.
//
// Arată cea mai recentă casetă a agentului pentru fiecare id din tabul ăsta,
// iar sub ea istoricul cifrei din `cfo_metrics`. Caseta spune ce e acum;
// graficul spune dacă e o zi proastă sau o pantă.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Casete } from '../cfo/Casete'
import { perioada } from '../cfo/ui'
import type { TabCaseta } from '../cfo/api'
import { Istoric } from '../metrici/Istoric'
import { azi, cuZile, useMetrici } from '../metrici/api'
import { ISTORIC, METRICI_FOLOSITE } from './config'
import { useCaseteDupaTab } from './api'

export function TabPage({
  tab, titlu, descriere, subtaburi, gol,
}: {
  tab: TabCaseta
  titlu: string
  descriere?: string
  subtaburi?: { cheie: TabCaseta; nume: string }[]
  gol?: React.ReactNode
}) {
  // Când se trece de la Vânzări la Stocuri, React refolosește aceeași
  // componentă (e același tip, în același loc), deci `useState(tab)` păstra
  // valoarea veche: pagina Stocuri arăta casetele de la Vânzări până la un
  // refresh. Starea se potrivește înapoi la prop atunci când el se schimbă.
  const [subtab, setSubtab] = useState<TabCaseta>(tab)
  const [tabAnterior, setTabAnterior] = useState<TabCaseta>(tab)
  if (tab !== tabAnterior) {
    setTabAnterior(tab)
    setSubtab(tab)
  }
  const { peTab, isLoading } = useCaseteDupaTab()
  const metrici = useMetrici(METRICI_FOLOSITE)

  const alese = peTab.get(subtab) ?? []
  const casete = alese.map((x) => x.caseta)
  const ceaMaiNoua = alese.map((x) => x.raport).sort((a, b) => (a.period_end < b.period_end ? 1 : -1))[0]

  const de_la = cuZile(azi(), -90)
  const pana_la = azi()
  const grafice = casete
    .map((c) => ({ c, ist: ISTORIC[c.id] }))
    .filter((x): x is { c: typeof x.c; ist: NonNullable<typeof x.ist> } => !!x.ist)

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">{titlu}</h1>
      {descriere && <p className="mt-0.5 text-sm text-[var(--text-2)]">{descriere}</p>}

      {subtaburi && subtaburi.length > 0 && (
        <div className="mt-4 flex gap-1 overflow-x-auto">
          {[{ cheie: tab, nume: titlu }, ...subtaburi].map((s) => (
            <button
              key={s.cheie}
              type="button"
              onClick={() => setSubtab(s.cheie)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
                subtab === s.cheie
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-2)] hover:bg-black/[0.05]'
              }`}
            >
              {s.nume}
            </button>
          ))}
        </div>
      )}

      {isLoading && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 rounded-[14px] border border-[var(--linie)] bg-[var(--card)]" />
          ))}
        </div>
      )}

      {!isLoading && casete.length === 0 && (
        <div className="mt-5 rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-6">
          <p className="text-sm text-[var(--text-2)]">
            {gol ?? 'Agentul n-a scris încă nicio casetă pentru secțiunea asta.'}
          </p>
        </div>
      )}

      {casete.length > 0 && (
        <>
          <div className="mt-5"><Casete casete={casete} deschisId={null} comuta={() => {}} /></div>
          {ceaMaiNoua && (
            <p className="mt-3 text-xs text-[var(--text-3)]">
              Din raportul de {perioada(ceaMaiNoua.period_start, ceaMaiNoua.period_end)} ·{' '}
              <Link to="/rapoarte" className="underline">toate rapoartele</Link>
            </p>
          )}
        </>
      )}

      {grafice.length > 0 && (
        <section className="mt-7">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
            Istoric · 90 de zile
          </h2>
          <div className="mt-2.5 grid gap-3 lg:grid-cols-2">
            {grafice.map(({ c, ist }) => (
              <Istoric
                key={c.id}
                randuri={metrici.data ?? []}
                metric={ist.metric}
                locatie={ist.locatie}
                nume={ist.nume}
                de_la={de_la}
                pana_la={pana_la}
                unit={c.unit === 'pct' ? 'pct' : 'RON'}
                baza={ist.baza}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
