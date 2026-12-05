import { Link } from 'react-router-dom'
import { DATORII, useAccounts, useInstitutions, zileRamase } from '../banca/api'
import { useAlerts, useLatestDaily, useRecommendations } from '../cfo/api'
import { Bec, bani, perioada } from '../cfo/ui'

const nf = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

export function OwnerDashboardPage() {
  const institutions = useInstitutions()
  const accounts = useAccounts()
  const raport = useLatestDaily()
  const alerte = useAlerts(true)
  const recomandari = useRecommendations()

  const conturi = accounts.data ?? []
  const totalRon = conturi
    .filter((a) => a.include_in_total && a.currency === 'RON' && !DATORII.includes(a.account_type))
    .reduce((s, a) => s + (a.current_balance ?? 0), 0)

  const rosii = (alerte.data ?? []).filter((a) => a.severity === 'red')
  const galbene = (alerte.data ?? []).filter((a) => a.severity === 'yellow')
  const deDecis = (recomandari.data ?? []).filter((r) => r.status === 'proposed')

  const deReconectat = (institutions.data ?? []).filter((i) => {
    if (i.status !== 'active') return true
    const zile = zileRamase(i.consent_expires_at)
    return zile != null && zile <= 14
  })

  return (
    <div className="mx-auto max-w-3xl p-4 pb-16">
      <h1 className="text-xl font-semibold text-gray-900">Acasă</h1>
      <p className="mt-1 text-sm text-gray-500">Drunken Rat SRL — Drunken Rat și Astur</p>

      {/* Ce cere acțiune, sus de tot */}
      {deReconectat.length > 0 && (
        <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-medium text-amber-900">Bănci care au nevoie de tine</p>
          <ul className="mt-2 space-y-1 text-sm text-amber-800">
            {deReconectat.map((i) => {
              const zile = zileRamase(i.consent_expires_at)
              return (
                <li key={i.id}>
                  {i.name} —{' '}
                  {i.status === 'consent_expired' || (zile != null && zile <= 0)
                    ? 'accesul a expirat, trebuie reconectată'
                    : `accesul expiră în ${zile} zile`}
                </li>
              )
            })}
          </ul>
          <Link to="/banca" className="mt-3 inline-block text-sm font-medium text-amber-900 underline">
            Mergi la bănci
          </Link>
        </div>
      )}

      {rosii.length > 0 && (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm font-medium text-red-900">
            {rosii.length === 1 ? 'O alertă roșie' : `${rosii.length} alerte roșii`}
          </p>
          <ul className="mt-2 space-y-2">
            {rosii.slice(0, 3).map((a) => (
              <li key={a.id} className="text-sm text-red-800">
                <span className="font-medium">{a.title}</span> — {a.message}
              </li>
            ))}
          </ul>
          <Link to="/alerte" className="mt-3 inline-block text-sm font-medium text-red-900 underline">
            Vezi alertele
          </Link>
        </div>
      )}

      {/* Cifre */}
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Link to="/banca" className="rounded-lg border border-gray-200 bg-white p-4 hover:border-gray-900">
          <p className="text-sm text-gray-500">În bancă, lei</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">
            {accounts.isLoading ? '—' : nf.format(totalRon)}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {conturi.length === 0
              ? 'nicio bancă legată'
              : `${conturi.length} ${conturi.length === 1 ? 'cont' : 'conturi'}`}
          </p>
        </Link>

        <Link to="/alerte" className="rounded-lg border border-gray-200 bg-white p-4 hover:border-gray-900">
          <p className="text-sm text-gray-500">Alerte deschise</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">
            {alerte.isLoading ? '—' : (alerte.data ?? []).length}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {rosii.length} roșii · {galbene.length} galbene
          </p>
        </Link>

        <Link to="/recomandari" className="rounded-lg border border-gray-200 bg-white p-4 hover:border-gray-900">
          <p className="text-sm text-gray-500">Așteaptă decizie</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">
            {recomandari.isLoading ? '—' : deDecis.length}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {deDecis.reduce((s, r) => s + (r.impact_ron_month ?? 0), 0) > 0
              ? `${bani(deDecis.reduce((s, r) => s + (r.impact_ron_month ?? 0), 0))}/lună în joc`
              : 'recomandări de la agent'}
          </p>
        </Link>
      </div>

      {/* Ultimul raport zilnic */}
      {raport.data && (
        <div className="mt-6 rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex items-start gap-3">
            <Bec nivel={raport.data.status_light} className="mt-1.5" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900">{raport.data.headline}</p>
              <p className="mt-1 text-xs text-gray-400">
                {perioada(raport.data.period_start, raport.data.period_end)}
              </p>
            </div>
          </div>

          {Object.keys(raport.data.kpis ?? {}).length > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 border-t border-gray-100 pt-4">
              {Object.entries(raport.data.kpis).map(([k, v]) => (
                <span key={k}>
                  <span className="block text-xs text-gray-400">{k}</span>
                  <span className="block text-sm font-medium text-gray-900">{String(v)}</span>
                </span>
              ))}
            </div>
          )}

          <Link to="/rapoarte" className="mt-4 inline-block text-sm font-medium text-gray-700 underline">
            Toate rapoartele
          </Link>
        </div>
      )}

      {!raport.isLoading && !raport.data && (
        <div className="mt-6 rounded-lg border border-dashed border-gray-300 p-6">
          <p className="text-sm font-medium text-gray-900">Agentul n-a scris încă nimic</p>
          <p className="mt-1 text-sm text-gray-500">
            Tabelele și adresele lui sunt gata. Când rulează prima dată, raportul apare aici.
          </p>
        </div>
      )}
    </div>
  )
}
