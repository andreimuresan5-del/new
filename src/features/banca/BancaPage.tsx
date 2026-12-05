import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  useAccounts,
  useFinishAuth,
  useInstitutions,
  useRecentTransactions,
  useSync,
  zileRamase,
  type Account,
  type Institution,
} from './api'
import { BankPickerDialog } from './BankPickerDialog'

const lei = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function bani(v: number | null, currency = 'RON') {
  if (v == null) return '—'
  return `${lei.format(v)} ${currency === 'RON' ? 'lei' : currency}`
}

function ziua(d: string) {
  return new Date(d).toLocaleDateString('ro-RO', { day: '2-digit', month: 'short' })
}

function StareBanca({ inst }: { inst: Institution }) {
  const zile = zileRamase(inst.consent_expires_at)

  if (inst.status === 'consent_expired') {
    return <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">de reconectat</span>
  }
  if (inst.status === 'error') {
    return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">eroare</span>
  }
  if (zile != null && zile <= 14) {
    return (
      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
        {zile <= 0 ? 'expirat' : `expiră în ${zile} zile`}
      </span>
    )
  }
  return (
    <span className="text-xs text-gray-400">
      {zile != null ? `acces încă ${zile} de zile` : 'conectată'}
    </span>
  )
}

export function BancaPage() {
  const [params, setParams] = useSearchParams()
  const [pickerDeschis, setPickerDeschis] = useState(false)

  const institutions = useInstitutions()
  const accounts = useAccounts()
  const transactions = useRecentTransactions(25)
  const finishAuth = useFinishAuth()
  const sync = useSync()

  // Întoarcerea de la bancă: ?code=…&state=… pe /banca
  const code = params.get('code')
  const state = params.get('state')
  const tratat = useRef(false)

  useEffect(() => {
    if (!code || !state || tratat.current) return
    tratat.current = true
    finishAuth.mutate(
      { code, state },
      {
        onSettled: () => {
          params.delete('code')
          params.delete('state')
          setParams(params, { replace: true })
        },
      },
    )
  }, [code, state, finishAuth, params, setParams])

  const conturi = accounts.data ?? []
  const totalRon = conturi
    .filter((a) => a.include_in_total && a.currency === 'RON')
    .reduce((s, a) => s + (a.current_balance ?? 0), 0)

  const peBanca = new Map<string, Account[]>()
  for (const a of conturi) {
    const list = peBanca.get(a.institution_id) ?? []
    list.push(a)
    peBanca.set(a.institution_id, list)
  }

  const numeCont = new Map(conturi.map((a) => [a.id, a.name]))

  return (
    <div className="mx-auto max-w-3xl p-4 pb-16">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Bănci</h1>
          <p className="mt-1 text-sm text-gray-500">
            Conturile firmei, citite direct de la bancă. Doar citire.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => sync.mutate()}
            disabled={sync.isPending}
            className="rounded-md border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:border-gray-900 disabled:opacity-50"
          >
            {sync.isPending ? 'Se actualizează…' : 'Actualizează'}
          </button>
          <button
            type="button"
            onClick={() => setPickerDeschis(true)}
            className="rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-700"
          >
            Leagă o bancă
          </button>
        </div>
      </div>

      {finishAuth.isPending && (
        <p className="mt-4 rounded-md bg-gray-50 p-3 text-sm text-gray-600">Se finalizează conectarea…</p>
      )}
      {finishAuth.isError && (
        <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700">
          {String((finishAuth.error as Error).message)}
        </p>
      )}
      {finishAuth.isSuccess && (
        <p className="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-800">
          {finishAuth.data.bank} conectată — {finishAuth.data.accounts}{' '}
          {finishAuth.data.accounts === 1 ? 'cont' : 'conturi'}.
        </p>
      )}
      {sync.isSuccess && sync.data.probleme.length > 0 && (
        <ul className="mt-4 space-y-1 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
          {sync.data.probleme.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      {sync.isError && (
        <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700">
          {String((sync.error as Error).message)}
        </p>
      )}

      {/* Total */}
      <div className="mt-6 rounded-lg border border-gray-200 bg-white p-4">
        <p className="text-sm text-gray-500">Total în conturile în lei</p>
        <p className="mt-1 text-3xl font-semibold text-gray-900">{bani(totalRon)}</p>
        <p className="mt-1 text-xs text-gray-400">
          Fără conturile scoase din total — de exemplu linia de credit, care se trage și se
          rambursează zilnic.
        </p>
      </div>

      {/* Bănci și conturi */}
      {institutions.isLoading && <p className="mt-6 text-sm text-gray-500">Se încarcă…</p>}

      {!institutions.isLoading && (institutions.data ?? []).length === 0 && (
        <div className="mt-6 rounded-lg border border-dashed border-gray-300 p-8 text-center">
          <p className="text-sm text-gray-600">Nicio bancă legată încă.</p>
          <button
            type="button"
            onClick={() => setPickerDeschis(true)}
            className="mt-3 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
          >
            Leagă prima bancă
          </button>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {(institutions.data ?? []).map((inst) => (
          <div key={inst.id} className="rounded-lg border border-gray-200 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
              <span className="font-medium text-gray-900">{inst.name}</span>
              <StareBanca inst={inst} />
            </div>
            <ul className="divide-y divide-gray-100">
              {(peBanca.get(inst.id) ?? []).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span>
                    <span className="block text-sm text-gray-900">{a.name}</span>
                    {a.iban && <span className="block text-xs text-gray-400">{a.iban}</span>}
                  </span>
                  <span className="shrink-0 text-sm font-medium text-gray-900">
                    {bani(a.current_balance, a.currency)}
                  </span>
                </li>
              ))}
              {(peBanca.get(inst.id) ?? []).length === 0 && (
                <li className="px-4 py-3 text-sm text-gray-400">Niciun cont legat.</li>
              )}
            </ul>
          </div>
        ))}
      </div>

      {/* Ultimele mișcări */}
      {(transactions.data ?? []).length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-semibold text-gray-900">Ultimele mișcări</h2>
          <ul className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
            {(transactions.data ?? []).map((t) => (
              <li key={t.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-sm text-gray-900">
                    {t.counterparty || t.description || 'Fără detalii'}
                  </span>
                  <span className="block text-xs text-gray-400">
                    {ziua(t.booking_date)} · {numeCont.get(t.account_id) ?? 'cont'}
                  </span>
                </span>
                <span
                  className={`shrink-0 text-sm font-medium ${
                    t.direction === 'in' ? 'text-green-700' : 'text-gray-900'
                  }`}
                >
                  {t.direction === 'in' ? '+' : '−'}
                  {bani(t.amount, t.currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {pickerDeschis && <BankPickerDialog onClose={() => setPickerDeschis(false)} />}
    </div>
  )
}
