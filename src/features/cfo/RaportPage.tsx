// Un raport, pe pagina lui: data, concluzia, casetele, întrebările, textul.

import { Link, useParams } from 'react-router-dom'
import { useReport, type Report } from './api'
import { RaportCasete } from './Casete'
import { KpiLista } from './Kpi'
import { Markdown } from './Markdown'
import { Bec, perioada } from './ui'

const FEL: Record<Report['kind'], string> = {
  daily: 'Flash', weekly: 'Săptămânal', monthly: 'Lunar', adhoc: 'Raport',
}

function ziLunga(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

export function RaportPage() {
  const { id } = useParams<{ id: string }>()
  const { data: r, isLoading } = useReport(id)

  if (isLoading) {
    return <p className="mx-auto max-w-5xl px-4 py-6 text-sm text-[var(--text-2)] sm:px-6">Se încarcă…</p>
  }
  if (!r) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <p className="text-sm text-[var(--text-2)]">Raportul nu există sau a fost șters.</p>
        <Link to="/rapoarte" className="mt-3 inline-block text-sm font-medium underline">Toate rapoartele</Link>
      </div>
    )
  }

  const casete = r.cards ?? []

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 lg:pb-16">
      <Link to="/rapoarte" className="text-sm text-[var(--text-2)] underline hover:text-[var(--text)]">
        ← Rapoarte
      </Link>

      <p className="mt-4 flex items-center gap-2 text-[13px] uppercase tracking-wider text-[var(--text-3)]">
        <Bec nivel={r.status_light} />
        {FEL[r.kind]} · {r.period_start === r.period_end ? ziLunga(r.period_end) : perioada(r.period_start, r.period_end)}
      </p>
      <h1 className="mt-1 text-2xl font-semibold leading-snug tracking-tight">{r.headline}</h1>

      {casete.length > 0 && (
        <div className="mt-6">
          <RaportCasete reportId={r.id} casete={casete} intrebari={r.decisions ?? []} />
        </div>
      )}

      {casete.length === 0 && Object.keys(r.kpis ?? {}).length > 0 && (
        <div className="mt-6 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-5">
          <KpiLista kpis={r.kpis} />
        </div>
      )}

      {r.body_md?.trim() && (
        <section className="mt-8 border-t border-[var(--linie)] pt-4">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
            Raportul complet
          </h2>
          <div className="mt-1"><Markdown text={r.body_md} /></div>
        </section>
      )}
    </div>
  )
}
