import { Link } from 'react-router-dom'
import { DATORII, useAccounts, useInstitutions, zileRamase } from '../banca/api'
import { useAlerts, useLatestDaily, useRecommendations, type Report } from '../cfo/api'
import { RaportCasete } from '../cfo/Casete'
import { KpiLista } from '../cfo/Kpi'
import { Bec, perioada } from '../cfo/ui'

const FEL: Record<Report['kind'], string> = {
  daily: 'Flash', weekly: 'Săptămânal', monthly: 'Lunar', adhoc: 'Raport',
}

function ziLunga(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}
import { useFluxZilnic, useVariatieSold } from './api'
import { FluxBani } from './FluxBani'

const lei0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

function Tile({
  eticheta, valoare, sub, to, accent,
}: {
  eticheta: string
  valoare: string
  sub?: React.ReactNode
  to: string
  accent?: 'grav' | 'atentie'
}) {
  return (
    <Link
      to={to}
      className="block rounded-xl border border-[var(--linie)] bg-[var(--card)] p-4 transition-colors hover:border-[var(--linie-tare)]"
    >
      <p className="text-xs text-[var(--text-2)]">{eticheta}</p>
      <p
        className={`cifre mt-1 text-2xl font-semibold ${
          accent === 'grav' ? 'text-[var(--grav)]' : accent === 'atentie' ? 'text-[var(--atentie)]' : ''
        }`}
      >
        {valoare}
      </p>
      {sub && <p className="mt-1 text-xs text-[var(--text-3)]">{sub}</p>}
    </Link>
  )
}

export function OwnerDashboardPage() {
  const institutions = useInstitutions()
  const accounts = useAccounts()
  const raport = useLatestDaily()
  const alerte = useAlerts(true)
  const recomandari = useRecommendations()
  const flux = useFluxZilnic(30)
  const variatie = useVariatieSold(7)

  const conturi = accounts.data ?? []
  const totalRon = conturi
    .filter((a) => a.include_in_total && a.currency === 'RON' && !DATORII.includes(a.account_type))
    .reduce((s, a) => s + (a.current_balance ?? 0), 0)
  const datorii = conturi
    .filter((a) => DATORII.includes(a.account_type) && a.currency === 'RON')
    .reduce((s, a) => s + (a.current_balance ?? 0), 0)

  const rosii = (alerte.data ?? []).filter((a) => a.severity === 'red')
  const deDecis = (recomandari.data ?? []).filter((r) => r.status === 'proposed')
  const deReconectat = (institutions.data ?? []).filter((i) => {
    if (i.is_manual) return false
    if (i.status !== 'active') return true
    const zile = zileRamase(i.consent_expires_at)
    return zile != null && zile <= 14
  })

  // Ce cere o reacție, într-un singur loc și în ordinea gravității.
  const deFacut = [
    ...rosii.map((a) => ({
      cheie: `a-${a.id}`, nivel: 'grav' as const, to: '/alerte',
      titlu: a.title, detaliu: a.message,
    })),
    ...deReconectat.map((i) => {
      const zile = zileRamase(i.consent_expires_at)
      return {
        cheie: `b-${i.id}`, nivel: 'atentie' as const, to: '/banca',
        titlu: `${i.name} — accesul la bancă`,
        detaliu: i.status !== 'active' || (zile != null && zile <= 0)
          ? 'A expirat. Fără reconectare, cifrele se opresc aici.'
          : `Expiră în ${zile} zile.`,
      }
    }),
    ...deDecis.slice(0, 3).map((r) => ({
      cheie: `r-${r.id}`, nivel: 'atentie' as const, to: '/recomandari',
      titlu: r.title, detaliu: r.decision_needed,
    })),
  ]

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-16 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Acasă</h1>
          <p className="mt-0.5 text-sm text-[var(--text-2)]">
            {new Date().toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
        {raport.data && (
          <span className="flex items-center gap-2 text-xs text-[var(--text-3)]">
            <Bec nivel={raport.data.status_light} />
            ultimul raport: {perioada(raport.data.period_start, raport.data.period_end)}
          </span>
        )}
      </div>

      {/* Cifrele mari */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--linie)] bg-[var(--card)] p-4 sm:col-span-2">
          <p className="text-xs text-[var(--text-2)]">Bani în conturi</p>
          <p className="cifre mt-1 text-4xl font-semibold tracking-tight">
            {accounts.isLoading ? '—' : `${lei0.format(totalRon)} lei`}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-3)]">
            {variatie.data
              ? `${variatie.data.diferenta >= 0 ? '↑' : '↓'} ${lei0.format(Math.abs(variatie.data.diferenta))} lei în ${variatie.data.zile} ${variatie.data.zile === 1 ? 'zi' : 'zile'}`
              : conturi.length === 0
                ? 'nicio bancă legată'
                : 'variația apare după câteva zile de istoric'}
            {datorii > 0 && ` · ${lei0.format(datorii)} lei credite de plată`}
          </p>
        </div>

        <Tile
          eticheta="Alerte deschise"
          valoare={alerte.isLoading ? '—' : String((alerte.data ?? []).length)}
          sub={rosii.length > 0 ? `${rosii.length} ${rosii.length === 1 ? 'roșie' : 'roșii'}` : 'niciuna roșie'}
          to="/alerte"
          accent={rosii.length > 0 ? 'grav' : undefined}
        />

        <Tile
          eticheta="Așteaptă decizia voastră"
          valoare={recomandari.isLoading ? '—' : String(deDecis.length)}
          sub={
            deDecis.reduce((s, r) => s + (r.impact_ron_month ?? 0), 0) > 0
              ? `${lei0.format(deDecis.reduce((s, r) => s + (r.impact_ron_month ?? 0), 0))} lei/lună în joc`
              : 'recomandări de la agent'
          }
          to="/recomandari"
          accent={deDecis.length > 0 ? 'atentie' : undefined}
        />
      </div>

      {/* Ce are nevoie de voi */}
      {deFacut.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold">Are nevoie de voi</h2>
          <ul className="mt-3 space-y-2">
            {deFacut.map((x) => (
              <li key={x.cheie}>
                <Link
                  to={x.to}
                  className="flex items-start gap-3 rounded-xl border border-[var(--linie)] bg-[var(--card)] p-4 transition-colors hover:border-[var(--linie-tare)]"
                >
                  <span
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                      x.nivel === 'grav' ? 'bg-[var(--grav)]' : 'bg-[var(--atentie)]'
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{x.titlu}</span>
                    <span className="mt-0.5 block text-sm text-[var(--text-2)]">{x.detaliu}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Graficul */}
      <div className="mt-6">
        {flux.isLoading && (
          <div className="h-64 rounded-xl border border-[var(--linie)] bg-[var(--card)]" />
        )}
        {flux.data && flux.data.some((z) => z.intrari || z.iesiri) && <FluxBani zile={flux.data} />}
      </div>

      {/* Ultimul raport. Când agentul trimite casete, raportul arată ca în
          machetă: data, concluzia mare, grila, întrebările. Fără casete
          rămâne forma veche, ca un raport mai vechi să nu dispară. */}
      {raport.data ? (
        (raport.data.cards ?? []).length > 0 ? (
          <section className="mt-8">
            <p className="text-[13px] uppercase tracking-wider text-[var(--text-3)]">
              {FEL[raport.data.kind]} · {ziLunga(raport.data.period_end)}
            </p>
            <h2 className="mt-1 text-2xl font-semibold leading-snug tracking-tight">
              {raport.data.headline}
            </h2>
            <div className="mt-5">
              <RaportCasete
                reportId={raport.data.id}
                casete={raport.data.cards}
                intrebari={raport.data.decisions ?? []}
                max={6}
              />
            </div>
            <Link to="/rapoarte" className="mt-6 inline-block text-sm font-medium text-[var(--text-2)] underline">
              Raport complet
            </Link>
          </section>
        ) : (
        <section className="mt-6 rounded-xl border border-[var(--linie)] bg-[var(--card)] p-5">
          <div className="flex items-start gap-3">
            <Bec nivel={raport.data.status_light} className="mt-1.5" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">{raport.data.headline}</h2>
              <p className="mt-0.5 text-xs text-[var(--text-3)]">
                {perioada(raport.data.period_start, raport.data.period_end)}
              </p>
            </div>
          </div>
          {Object.keys(raport.data.kpis ?? {}).length > 0 && (
            <div className="mt-5 border-t border-[var(--linie)] pt-4">
              <KpiLista kpis={raport.data.kpis} max={6} />
            </div>
          )}
          <Link to="/rapoarte" className="mt-4 inline-block text-sm font-medium text-[var(--text-2)] underline">
            Toate rapoartele
          </Link>
        </section>
        )
      ) : (
        !raport.isLoading && (
          <section className="mt-6 rounded-xl border border-dashed border-[var(--linie-tare)] p-6">
            <h2 className="text-sm font-semibold">Agentul n-a scris încă nimic</h2>
            <p className="mt-1 text-sm text-[var(--text-2)]">
              Când rulează prima dată, raportul zilnic apare aici.
            </p>
          </section>
        )
      )}
    </div>
  )
}
