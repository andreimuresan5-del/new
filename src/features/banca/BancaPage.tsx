import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  DATORII,
  useAccounts,
  useFinishAuth,
  useInstitutions,
  useRecentTransactions,
  useSync,
  useUpdateManualBalance,
  zileDeLaActualizare,
  zileRamase,
  type Account,
  type Institution,
} from './api'
import { BankPickerDialog } from './BankPickerDialog'
import { ContManualDialog } from './ContManualDialog'
import { CaseteBanci } from './CaseteBanci'
import { TabelBani } from '../trezorerie/TabelBani'

const lei = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function bani(v: number | null, currency = 'RON') {
  if (v == null) return '—'
  return `${lei.format(v)} ${currency === 'RON' ? 'lei' : currency}`
}

function ziua(d: string) {
  return new Date(d).toLocaleDateString('ro-RO', { day: '2-digit', month: 'short' })
}

function StareBanca({ inst }: { inst: Institution }) {
  if (inst.is_manual) {
    return <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-xs font-medium text-[var(--text-2)]">scrisă de mână</span>
  }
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
  return <span className="text-xs text-[var(--text-3)]">{zile != null ? `acces încă ${zile} de zile` : 'conectată'}</span>
}

function RandCont({ a }: { a: Account }) {
  const [editez, setEditez] = useState(false)
  const [val, setVal] = useState(String(a.current_balance ?? ''))
  const update = useUpdateManualBalance()
  const vechime = a.is_manual ? zileDeLaActualizare(a.updated_at) : null
  const datorie = DATORII.includes(a.account_type)

  return (
    <li className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-sm text-[var(--text)]">{a.name}</span>
          {a.iban && <span className="block text-xs text-[var(--text-3)]">{a.iban}</span>}
          {a.is_manual && (
            <span className="block text-xs text-[var(--text-3)]">
              {datorie ? 'datorie · ' : ''}
              scris {vechime === 0 ? 'azi' : `acum ${vechime} ${vechime === 1 ? 'zi' : 'de zile'}`}
            </span>
          )}
        </span>
        <span className="shrink-0 text-right">
          <span className={`block text-sm font-medium ${datorie ? 'text-[var(--text-2)]' : 'text-[var(--text)]'}`}>
            {datorie && a.current_balance ? '−' : ''}{bani(a.current_balance, a.currency)}
          </span>
          {a.is_manual && !editez && (
            <button
              type="button"
              onClick={() => setEditez(true)}
              className="mt-0.5 text-xs font-medium text-[var(--text-3)] hover:text-[var(--text)]"
            >
              Schimbă
            </button>
          )}
        </span>
      </div>

      {editez && (
        <div className="mt-2 flex items-center gap-2">
          <input
            inputMode="decimal"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            className="w-40 rounded-md border border-[var(--linie)] p-2 text-sm"
          />
          <button
            type="button"
            disabled={update.isPending}
            onClick={() => {
              const n = Number(val.replace(/\s/g, '').replace(',', '.'))
              if (!Number.isFinite(n)) return
              update.mutate({ id: a.id, sold: n }, { onSuccess: () => setEditez(false) })
            }}
            className="rounded-md bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white hover:bg-black/80 disabled:opacity-50"
          >
            Salvează
          </button>
          <button
            type="button"
            onClick={() => { setEditez(false); setVal(String(a.current_balance ?? '')) }}
            className="text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)]"
          >
            Renunță
          </button>
        </div>
      )}
    </li>
  )
}

export function BancaPage() {
  const [params, setParams] = useSearchParams()
  const [pickerDeschis, setPickerDeschis] = useState(false)
  const [manualDeschis, setManualDeschis] = useState(false)

  const institutions = useInstitutions()
  const accounts = useAccounts()
  const transactions = useRecentTransactions(25)
  const finishAuth = useFinishAuth()
  const sync = useSync()

  const code = params.get('code')
  const state = params.get('state')
  const tratat = useRef(false)

  useEffect(() => {
    if (!code || !state || tratat.current) return
    tratat.current = true
    finishAuth.mutate({ code, state }, {
      onSettled: () => {
        params.delete('code')
        params.delete('state')
        setParams(params, { replace: true })
      },
    })
  }, [code, state, finishAuth, params, setParams])

  const conturi = accounts.data ?? []
  const totalRon = conturi
    .filter((a) => a.include_in_total && a.currency === 'RON' && !DATORII.includes(a.account_type))
    .reduce((s, a) => s + (a.current_balance ?? 0), 0)
  const totalDatorii = conturi
    .filter((a) => DATORII.includes(a.account_type) && a.currency === 'RON')
    .reduce((s, a) => s + (a.current_balance ?? 0), 0)

  const peBanca = new Map<string, Account[]>()
  for (const a of conturi) {
    const list = peBanca.get(a.institution_id) ?? []
    list.push(a)
    peBanca.set(a.institution_id, list)
  }
  const numeCont = new Map(conturi.map((a) => [a.id, a.name]))

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 lg:pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text)]">Bănci &amp; cash</h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">Conturile firmei, citite direct de la bancă. Doar citire.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => sync.mutate()}
            disabled={sync.isPending}
            className="rounded-md border border-[var(--linie)] px-3 py-2 text-sm font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)] disabled:opacity-50"
          >
            {sync.isPending ? 'Se actualizează…' : 'Actualizează'}
          </button>
          <button
            type="button"
            onClick={() => setManualDeschis(true)}
            className="rounded-md border border-[var(--linie)] px-3 py-2 text-sm font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)]"
          >
            Cont manual
          </button>
          <button
            type="button"
            onClick={() => setPickerDeschis(true)}
            className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white hover:bg-black/80"
          >
            Leagă o bancă
          </button>
        </div>
      </div>

      <TabelBani />
      <CaseteBanci />

      {finishAuth.isPending && (
        <p className="mt-4 rounded-md bg-black/[0.03] p-3 text-sm text-[var(--text-2)]">Se finalizează conectarea…</p>
      )}
      {finishAuth.isError && (
        <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700">{String((finishAuth.error as Error).message)}</p>
      )}
      {finishAuth.isSuccess && (
        <p className="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-800">
          {finishAuth.data.bank} conectată — {finishAuth.data.accounts}{' '}
          {finishAuth.data.accounts === 1 ? 'cont' : 'conturi'}.
        </p>
      )}
      {sync.isSuccess && (
        <p className="mt-4 rounded-md bg-black/[0.03] p-3 text-sm text-[var(--text-2)]">
          {sync.data.tranzactii_importate > 0
            ? `${sync.data.tranzactii_importate} mișcări citite.`
            : 'Soldurile sunt la zi. Nicio mișcare nouă.'}
        </p>
      )}
      {sync.isSuccess && sync.data.probleme.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
          {sync.data.probleme.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      {sync.isError && (
        <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700">{String((sync.error as Error).message)}</p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[var(--linie)] bg-[var(--card)] p-4">
          <p className="text-sm text-[var(--text-2)]">Bani în conturi</p>
          <p className="mt-1 text-3xl font-semibold text-[var(--text)]">{bani(totalRon)}</p>
          <p className="mt-1 text-xs text-[var(--text-3)]">Doar conturile curente, în lei.</p>
        </div>
        {totalDatorii > 0 && (
          <div className="rounded-xl border border-[var(--linie)] bg-[var(--card)] p-4">
            <p className="text-sm text-[var(--text-2)]">Credite de plată</p>
            <p className="mt-1 text-3xl font-semibold text-[var(--text-2)]">{bani(totalDatorii)}</p>
            <p className="mt-1 text-xs text-[var(--text-3)]">Datorii. Nu se scad și nu se adună la banii de sus.</p>
          </div>
        )}
      </div>

      {institutions.isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}

      {!institutions.isLoading && (institutions.data ?? []).length === 0 && (
        <div className="mt-6 rounded-lg border border-dashed border-[var(--linie-tare)] p-8 text-center">
          <p className="text-sm text-[var(--text-2)]">Nicio bancă legată încă.</p>
          <button
            type="button"
            onClick={() => setPickerDeschis(true)}
            className="mt-3 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-black/80"
          >
            Leagă prima bancă
          </button>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {(institutions.data ?? []).map((inst) => (
          <div key={inst.id} className="rounded-xl border border-[var(--linie)] bg-[var(--card)]">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--linie)] px-4 py-3">
              <span className="font-medium text-[var(--text)]">{inst.name}</span>
              <StareBanca inst={inst} />
            </div>
            <ul className="divide-y divide-[var(--linie)]">
              {(peBanca.get(inst.id) ?? []).map((a) => <RandCont key={a.id} a={a} />)}
              {(peBanca.get(inst.id) ?? []).length === 0 && (
                <li className="px-4 py-3 text-sm text-[var(--text-3)]">Niciun cont legat.</li>
              )}
            </ul>
          </div>
        ))}
      </div>

      {(transactions.data ?? []).length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-semibold text-[var(--text)]">Ultimele mișcări</h2>
          <ul className="mt-3 divide-y divide-[var(--linie)] rounded-xl border border-[var(--linie)] bg-[var(--card)]">
            {(transactions.data ?? []).map((t) => (
              <li key={t.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-sm text-[var(--text)]">
                    {t.counterparty || t.description || 'Fără detalii'}
                  </span>
                  <span className="block text-xs text-[var(--text-3)]">
                    {ziua(t.booking_date)} · {numeCont.get(t.account_id) ?? 'cont'}
                  </span>
                </span>
                <span className={`shrink-0 text-sm font-medium ${t.direction === 'in' ? 'text-[var(--bun-text)]' : 'text-[var(--text)]'}`}>
                  {t.direction === 'in' ? '+' : '−'}{bani(t.amount, t.currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {pickerDeschis && <BankPickerDialog onClose={() => setPickerDeschis(false)} />}
      {manualDeschis && <ContManualDialog onClose={() => setManualDeschis(false)} />}
    </div>
  )
}
