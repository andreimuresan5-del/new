import { useState } from 'react'
import { useAddManualAccount, type AccountType } from './api'

const TIPURI: { cheie: AccountType; nume: string; explicatie: string }[] = [
  { cheie: 'loan', nume: 'Credit cu rate', explicatie: 'Datorie. Nu se adună la banii din conturi.' },
  { cheie: 'credit_line', nume: 'Linie de credit', explicatie: 'Datorie. Nu se adună la banii din conturi.' },
  { cheie: 'checking', nume: 'Cont curent', explicatie: 'Bani. Se adună la total.' },
  { cheie: 'cash', nume: 'Numerar', explicatie: 'Bani. Se adună la total.' },
]

export function ContManualDialog({ onClose }: { onClose: () => void }) {
  const [banca, setBanca] = useState('')
  const [cont, setCont] = useState('')
  const [tip, setTip] = useState<AccountType>('loan')
  const [sold, setSold] = useState('')
  const adauga = useAddManualAccount()

  const valoare = Number(sold.replace(/\s/g, '').replace(',', '.'))
  const valid = banca.trim() && cont.trim() && Number.isFinite(valoare)
  const ales = TIPURI.find((t) => t.cheie === tip)!

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[85svh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-[var(--card)] p-5 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text)]">Cont ținut manual</h2>
            <p className="mt-1 text-sm text-[var(--text-2)]">
              Pentru băncile care nu se pot lega automat. Soldul îl scrii tu, și rămâne așa până
              îl schimbi.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-[var(--text-2)] hover:text-[var(--text)]">
            Închide
          </button>
        </div>

        <label className="mt-5 block text-sm font-medium text-[var(--text-2)]">Banca</label>
        <input
          value={banca}
          onChange={(e) => setBanca(e.target.value)}
          placeholder="ProCredit"
          className="mt-1 w-full rounded-md border border-[var(--linie)] p-2 text-sm"
        />

        <label className="mt-4 block text-sm font-medium text-[var(--text-2)]">Cum îi spui contului</label>
        <input
          value={cont}
          onChange={(e) => setCont(e.target.value)}
          placeholder="Credit investiții"
          className="mt-1 w-full rounded-md border border-[var(--linie)] p-2 text-sm"
        />

        <label className="mt-4 block text-sm font-medium text-[var(--text-2)]">Ce fel de cont e</label>
        <select
          value={tip}
          onChange={(e) => setTip(e.target.value as AccountType)}
          className="mt-1 w-full rounded-md border border-[var(--linie)] p-2 text-sm"
        >
          {TIPURI.map((t) => <option key={t.cheie} value={t.cheie}>{t.nume}</option>)}
        </select>
        <p className="mt-1 text-xs text-[var(--text-3)]">{ales.explicatie}</p>

        <label className="mt-4 block text-sm font-medium text-[var(--text-2)]">
          {tip === 'loan' || tip === 'credit_line' ? 'Cât mai e de plată, în lei' : 'Soldul, în lei'}
        </label>
        <input
          inputMode="decimal"
          value={sold}
          onChange={(e) => setSold(e.target.value)}
          placeholder="0"
          className="mt-1 w-full rounded-md border border-[var(--linie)] p-2 text-sm"
        />

        {adauga.isError && (
          <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-700">
            {String((adauga.error as Error).message)}
          </p>
        )}

        <button
          type="button"
          disabled={!valid || adauga.isPending}
          onClick={() =>
            adauga.mutate(
              { banca: banca.trim(), cont: cont.trim(), tip, currency: 'RON', sold: valoare },
              { onSuccess: onClose },
            )
          }
          className="mt-5 w-full rounded-md bg-[var(--accent)] py-2.5 text-sm font-medium text-white hover:bg-black/80 disabled:opacity-50"
        >
          {adauga.isPending ? 'Se salvează…' : 'Adaugă'}
        </button>
      </div>
    </div>
  )
}
