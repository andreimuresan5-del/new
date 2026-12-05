import { Link } from 'react-router-dom'
import { useAccounts, useInstitutions, zileRamase } from '../banca/api'

const lei = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

export function OwnerDashboardPage() {
  const institutions = useInstitutions()
  const accounts = useAccounts()

  const conturi = accounts.data ?? []
  const totalRon = conturi
    .filter((a) => a.include_in_total && a.currency === 'RON')
    .reduce((s, a) => s + (a.current_balance ?? 0), 0)

  // Băncile care au nevoie de om: consimțământ expirat, sau pe terminate.
  const deReconectat = (institutions.data ?? []).filter((i) => {
    if (i.status !== 'active') return true
    const zile = zileRamase(i.consent_expires_at)
    return zile != null && zile <= 14
  })

  return (
    <div className="mx-auto max-w-3xl p-4 pb-16">
      <h1 className="text-xl font-semibold text-gray-900">Acasă</h1>
      <p className="mt-1 text-sm text-gray-500">Drunken Rat SRL — Drunken Rat și Astur</p>

      {deReconectat.length > 0 && (
        <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-medium text-amber-900">Bănci care au nevoie de tine</p>
          <ul className="mt-2 space-y-1 text-sm text-amber-800">
            {deReconectat.map((i) => {
              const zile = zileRamase(i.consent_expires_at)
              return (
                <li key={i.id}>
                  {i.name} —{' '}
                  {i.status === 'consent_expired'
                    ? 'accesul a expirat, trebuie reconectată'
                    : zile != null && zile <= 0
                      ? 'accesul a expirat'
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

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Link to="/banca" className="rounded-lg border border-gray-200 bg-white p-4 hover:border-gray-900">
          <p className="text-sm text-gray-500">În bancă, lei</p>
          <p className="mt-1 text-3xl font-semibold text-gray-900">
            {accounts.isLoading ? '—' : lei.format(totalRon)}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {conturi.length === 0
              ? 'Nicio bancă legată încă'
              : `${conturi.length} ${conturi.length === 1 ? 'cont' : 'conturi'}, ${
                  (institutions.data ?? []).length
                } ${(institutions.data ?? []).length === 1 ? 'bancă' : 'bănci'}`}
          </p>
        </Link>

        <Link to="/concurenta" className="rounded-lg border border-gray-200 bg-white p-4 hover:border-gray-900">
          <p className="text-sm text-gray-500">Concurență</p>
          <p className="mt-1 text-sm text-gray-900">Meniuri, prețuri, recenzii</p>
          <p className="mt-1 text-xs text-gray-400">Scanarea e oprită</p>
        </Link>
      </div>

      <div className="mt-8 rounded-lg border border-dashed border-gray-300 p-6">
        <p className="text-sm font-medium text-gray-900">Rapoartele agenților</p>
        <p className="mt-1 text-sm text-gray-500">
          Aici vor veni alertele, recomandările și rapoartele agentului financiar. Partea de
          bănci e gata; restul se construiește.
        </p>
      </div>
    </div>
  )
}
