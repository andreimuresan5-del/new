// Soldul de la care pornește fiecare registru.
//
// Fără el, aplicația poate arăta mișcările, dar nu soldul după fiecare. Nu-l
// presupunem zero: un registru care pornește de la zero când de fapt erau
// 3.000 de lei în casă arată un minus care nu există.

import { useState } from 'react'
import { LOCATII } from '../cfo/api'
import { azi } from '../metrici/api'
import { useSalveazaSoldInitial, useSolduriInitiale, type Registru } from './api'

const nr2 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const REGISTRE: { cheie: Registru; nume: string }[] = [
  { cheie: 'casa', nume: 'Casă' },
  { cheie: 'avansuri', nume: 'Avansuri' },
]

export function SolduriInitiale() {
  const { data } = useSolduriInitiale()
  const salveaza = useSalveazaSoldInitial()
  const [editez, setEditez] = useState<string | null>(null)
  const [zi, setZi] = useState(azi())
  const [valoare, setValoare] = useState('')

  return (
    <section className="mt-9">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
        Solduri inițiale de registru
      </h2>
      <p className="mt-1 text-sm text-[var(--text-2)]">
        De la ce sumă și de la ce dată pornește fiecare registru. Agentul trimite mișcările;
        soldul de după fiecare mișcare îl calculează aplicația pornind de aici.
      </p>

      <ul className="mt-3 space-y-2">
        {REGISTRE.flatMap((r) => [1, 2].map((l) => {
          const cheie = `${r.cheie}-${l}`
          const existent = (data ?? []).find((s) => s.register === r.cheie && s.location_id === l)
          const deschis = editez === cheie
          return (
            <li key={cheie} className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium">
                  {r.nume} <span className="text-[var(--text-2)]">· {LOCATII[l]}</span>
                </p>
                <p className={`cifre text-sm font-semibold ${existent ? '' : 'text-[var(--text-3)]'}`}>
                  {existent ? `${nr2.format(existent.amount)} lei` : 'nesetat'}
                </p>
              </div>
              {existent && (
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  de la {existent.day.split('-').reverse().join('.')}
                  {existent.set_by ? ` · pus de ${existent.set_by}` : ''}
                </p>
              )}

              {deschis ? (
                <div className="mt-2.5 flex flex-wrap items-end gap-2">
                  <label className="text-sm">
                    <span className="block text-xs text-[var(--text-2)]">Data</span>
                    <input type="date" value={zi} onChange={(e) => setZi(e.target.value)}
                      className="mt-1 rounded-md border border-[var(--linie-tare)] px-3 py-1.5" />
                  </label>
                  <label className="text-sm">
                    <span className="block text-xs text-[var(--text-2)]">Sold (lei)</span>
                    <input inputMode="decimal" value={valoare} onChange={(e) => setValoare(e.target.value)}
                      placeholder="0,00"
                      className="mt-1 w-32 rounded-md border border-[var(--linie-tare)] px-3 py-1.5" />
                  </label>
                  <button
                    type="button"
                    disabled={salveaza.isPending || valoare.trim() === ''}
                    onClick={() => salveaza.mutate(
                      { register: r.cheie, location_id: l, day: zi, amount: Number(valoare.replace(',', '.')) },
                      { onSuccess: () => { setEditez(null); setValoare('') } },
                    )}
                    className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Salvează
                  </button>
                  <button type="button" onClick={() => setEditez(null)}
                    className="text-sm text-[var(--text-2)] hover:text-[var(--text)]">
                    Renunță
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditez(cheie)
                    setZi(existent?.day ?? azi())
                    setValoare(existent ? String(existent.amount) : '')
                  }}
                  className="mt-2 text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)]"
                >
                  {existent ? 'Schimbă' : 'Pune soldul'}
                </button>
              )}
            </li>
          )
        }))}
      </ul>
    </section>
  )
}
