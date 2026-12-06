// Lista rapoartelor, pe tipuri. Un clic deschide raportul pe pagina lui.
//
// „Meniul zilei" nu e un tip în baza de date — e un raport zilnic al cărui
// titlu începe așa. Îl separăm aici pentru că se citește altfel: nu e despre
// firmă, e despre o decizie de bucătărie.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useReports, type Report } from './api'
import { Bec, Gol, perioada } from './ui'

type Fel = 'daily' | 'weekly' | 'monthly' | 'meniul-zilei'

const FELURI: { cheie: Fel; nume: string }[] = [
  { cheie: 'daily', nume: 'Zilnic' },
  { cheie: 'weekly', nume: 'Săptămânal' },
  { cheie: 'meniul-zilei', nume: 'Meniul zilei' },
  { cheie: 'monthly', nume: 'Lunar' },
]

function esteMeniulZilei(r: Report): boolean {
  return /^meniul zilei/i.test(r.headline.trim())
}

export function RapoartePage() {
  const [fel, setFel] = useState<Fel>('daily')
  const { data, isLoading } = useReports()

  // Un raport adhoc fără casete și fără text e doar transportul unor cifre —
  // agentul de break-even trimitea unul în fiecare zi ca să poată scrie
  // metricii. În listă n-are ce căuta: nu e nimic de citit în el.
  const toate = (data ?? []).filter(
    (r) => !(r.kind === 'adhoc' && (r.cards ?? []).length === 0 && !r.body_md?.trim()),
  )
  const lista = fel === 'meniul-zilei'
    ? toate.filter(esteMeniulZilei)
    : toate.filter((r) => r.kind === fel && !esteMeniulZilei(r))

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">Rapoarte</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">Ce a scris agentul, pe zi, pe săptămână și pe lună.</p>

      <div className="mt-4 flex gap-1 overflow-x-auto">
        {FELURI.map((f) => {
          const cate = f.cheie === 'meniul-zilei'
            ? toate.filter(esteMeniulZilei).length
            : toate.filter((r) => r.kind === f.cheie && !esteMeniulZilei(r)).length
          return (
            <button
              key={f.cheie}
              type="button"
              onClick={() => setFel(f.cheie)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
                fel === f.cheie ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-2)] hover:bg-black/[0.05]'
              }`}
            >
              {f.nume}{cate > 0 ? ` · ${cate}` : ''}
            </button>
          )
        })}
      </div>

      {isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}
      {!isLoading && lista.length === 0 && <Gol text="Niciun raport de felul ăsta încă." />}

      <ul className="mt-5 space-y-2">
        {lista.map((r) => (
          <li key={r.id}>
            <Link
              to={`/rapoarte/${r.id}`}
              className="flex items-start gap-3 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4 transition-colors hover:border-[var(--linie-tare)]"
            >
              <Bec nivel={r.status_light} className="mt-1.5" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{r.headline}</span>
                <span className="mt-1 block text-xs text-[var(--text-3)]">
                  {perioada(r.period_start, r.period_end)}
                  {(r.cards ?? []).length > 0 ? ` · ${r.cards.length} casete` : ''}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
