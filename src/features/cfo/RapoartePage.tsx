import { useState } from 'react'
import { useReports, type Report } from './api'
import { KpiLista } from './Kpi'
import { Markdown } from './Markdown'
import { Bec, Gol, perioada } from './ui'

const FELURI: { cheie: Report['kind'] | 'toate'; nume: string }[] = [
  { cheie: 'toate', nume: 'Toate' },
  { cheie: 'daily', nume: 'Zilnic' },
  { cheie: 'weekly', nume: 'Săptămânal' },
  { cheie: 'monthly', nume: 'Lunar' },
]

export function RapoartePage() {
  const [fel, setFel] = useState<Report['kind'] | 'toate'>('toate')
  const [deschis, setDeschis] = useState<string | null>(null)
  const { data, isLoading } = useReports(fel === 'toate' ? undefined : fel)

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-16 sm:px-6">
      <h1 className="text-xl font-semibold text-[var(--text)]">Rapoarte</h1>
      <p className="mt-1 text-sm text-[var(--text-2)]">Ce a scris agentul, pe zi, pe săptămână și pe lună.</p>

      <div className="mt-4 flex gap-1 overflow-x-auto">
        {FELURI.map((f) => (
          <button
            key={f.cheie}
            type="button"
            onClick={() => setFel(f.cheie)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
              fel === f.cheie ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-2)] hover:bg-black/[0.05]'
            }`}
          >
            {f.nume}
          </button>
        ))}
      </div>

      {isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}
      {!isLoading && (data ?? []).length === 0 && <Gol text="Niciun raport încă." />}

      <ul className="mt-5 space-y-3">
        {(data ?? []).map((r) => {
          const esteDeschis = deschis === r.id
          return (
            <li key={r.id} className="rounded-xl border border-[var(--linie)] bg-[var(--card)]">
              <button
                type="button"
                onClick={() => setDeschis(esteDeschis ? null : r.id)}
                className="flex w-full items-start gap-3 p-4 text-left"
              >
                <Bec nivel={r.status_light} className="mt-1.5" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--text)]">{r.headline}</span>
                  <span className="mt-1 block text-xs text-[var(--text-3)]">
                    {perioada(r.period_start, r.period_end)}
                  </span>
                </span>
                <span className="shrink-0 text-sm text-[var(--text-3)]">{esteDeschis ? '−' : '+'}</span>
              </button>

              {esteDeschis && (
                <div className="border-t border-[var(--linie)] px-4 pb-4">
                  <div className="mt-4">
                    <KpiLista kpis={r.kpis ?? {}} />
                  </div>
                  <Markdown text={r.body_md} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
