// Istoricul săptămânal al unui indicator.
//
// Ajunge aici cineva care s-a uitat la o casetă de pe Acasă și vrea să știe
// dacă cifra de azi e o excepție sau o pantă.

import { Link, useParams } from 'react-router-dom'
import { LOCATII } from '../cfo/api'
import { NUME_INDICATOR, METRICI_FOLOSITE } from '../taburi/config'
import { azi, cuZile, serie, useMetrici } from './api'
import { Istoric } from './Istoric'

export function IndicatorPage() {
  const { metric } = useParams<{ metric: string }>()
  const metrici = useMetrici(METRICI_FOLOSITE)
  const m = metrici.data ?? []

  const cheie = metric ?? ''
  const info = NUME_INDICATOR[cheie]
  const nume = info?.nume ?? cheie.replace(/_/g, ' ')
  const unit: 'RON' | 'pct' | 'weeks' = info?.unit ?? 'RON'

  // Un an înapoi: un indicator săptămânal are ~52 de puncte, destul cât să se
  // vadă un sezon, nu doar ultimele două săptămâni.
  const de_la = cuZile(azi(), -365)
  const pana_la = azi()

  type Serie = { locatie: number | null | 'grup'; nume: string }
  const serii: Serie[] = ([
    { locatie: 'grup', nume: `${nume} · grup` },
    { locatie: 1, nume: `${nume} · ${LOCATII[1]}` },
    { locatie: 2, nume: `${nume} · ${LOCATII[2]}` },
  ] as Serie[]).filter((s) => serie(m, cheie, de_la, pana_la, s.locatie).length >= 2)

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <Link to="/" className="text-sm text-[var(--text-2)] underline hover:text-[var(--text)]">
        ← Acasă
      </Link>
      <h1 className="mt-3 text-xl font-semibold tracking-tight">{nume}</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">Ultimul an, așa cum l-a raportat agentul.</p>

      {metrici.isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}

      {!metrici.isLoading && serii.length === 0 && (
        <p className="mt-5 rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-6 text-sm text-[var(--text-2)]">
          Nu există încă destule măsurători pentru un grafic. Apare după câteva raportări.
        </p>
      )}

      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        {serii.map((s) => (
          <Istoric
            key={String(s.locatie)}
            randuri={m}
            metric={cheie}
            locatie={s.locatie}
            nume={s.nume}
            de_la={de_la}
            pana_la={pana_la}
            unit={unit}
            // Procentele și săptămânile pornesc de la minim: un prime cost
            // între 62 și 74% desenat de la zero arată ca douăzeci de bare
            // identice, adică exact ce nu vrei să vezi.
            baza={unit === 'RON' ? 'zero' : 'minim'}
          />
        ))}
      </div>
    </div>
  )
}
