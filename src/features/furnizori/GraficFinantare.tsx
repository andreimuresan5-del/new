// Golul de finanțare, săptămână de săptămână, cu restul indicatorilor sub el.
//
// O singură serie desenată: golul de finanțare, în lei. Celelalte șase vin în
// unități care n-au nimic de-a face una cu alta — lei, procente, zile — iar
// suprapuse pe aceeași imagine ar fi două axe, adică o comparație falsă între
// mărimi care nu se compară. Stau în rândul de sub grafic, al săptămânii peste
// care treci, și în tabelul de dedesubt.

import { useState } from 'react'
import type { SaptamanaFinantare } from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

function ziScurta(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', { day: '2-digit', month: 'short' })
}

function pct(v: number | null): string {
  return v == null ? '—' : `${nr1.format(v).replace(',0', '')}%`
}

function zile(v: number | null): string {
  return v == null ? '—' : `${nr1.format(v).replace(',0', '')} ${Math.abs(v) === 1 ? 'zi' : 'zile'}`
}

const RANDURI: { cheie: keyof SaptamanaFinantare; nume: string; cum: (v: number | null) => string }[] = [
  { cheie: 'payables_goods', nume: 'Datorii la furnizorii de marfă', cum: (v) => (v == null ? '—' : `${lei(v)} lei`) },
  { cheie: 'stock_coverage_pct', nume: 'Stocul acoperă din datorii', cum: pct },
  { cheie: 'stock_days_total', nume: 'Zile de stoc', cum: zile },
  { cheie: 'supplier_days', nume: 'Zile de furnizor', cum: zile },
  { cheie: 'cash_cycle_days', nume: 'Ciclul de numerar', cum: zile },
  { cheie: 'payables_sales_days', nume: 'Datorii, în zile de vânzări', cum: zile },
]

export function GraficFinantare({ saptamani }: { saptamani: SaptamanaFinantare[] }) {
  const [activ, setActiv] = useState<number | null>(null)

  if (saptamani.length === 0) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">
          Golul de finanțare: fără date încă. Se desenează din{' '}
          <code>supplier_financing_gap</code>, scris săptămânal, pe grup.
        </p>
      </div>
    )
  }

  // Golul poate fi și negativ — stocul acoperă datoriile — deci scara pornește
  // de la zero doar dacă n-avem minusuri. Altfel bara ar ieși din cadru.
  const valori = saptamani.map((s) => s.gol)
  const sus = Math.max(...valori, 0)
  const jos = Math.min(...valori, 0)
  const intindere = Math.max(sus - jos, 1)
  const linieZero = (sus / intindere) * 100

  const a = activ != null ? saptamani[activ] : null

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">
          Golul de finanțare — datorii la furnizorii de marfă minus stoc
        </p>
        <p className="text-xs text-[var(--text-3)]">{lei(jos)} → {lei(sus)} lei</p>
      </div>

      <div className="mt-2 min-h-[2.75rem]">
        {a ? (
          <>
            <p className="text-sm">
              <span className="text-[var(--text-2)]">săpt. {ziScurta(a.zi)}</span>
              <span className="cifre ml-3 font-semibold">{lei(a.gol)} lei</span>
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-2)]">
              {RANDURI
                .filter((r) => a[r.cheie] != null)
                .map((r) => `${r.nume.toLowerCase()}: ${r.cum(a[r.cheie] as number | null)}`)
                .join(' · ') || 'restul indicatorilor: fără date în săptămâna asta'}
            </p>
          </>
        ) : (
          <p className="text-xs text-[var(--text-3)]">
            {saptamani.length} {saptamani.length === 1 ? 'săptămână' : 'săptămâni'} · treci peste
            una ca să-i vezi cifrele
          </p>
        )}
      </div>

      <div className="relative mt-1 flex h-28 justify-center gap-2" onMouseLeave={() => setActiv(null)}>
        {/* Linia lui zero: fără ea, o bară în jos arată ca una mică în sus. */}
        {jos < 0 && (
          <span
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--linie-tare)]"
            style={{ top: `${linieZero}%` }}
          />
        )}
        {saptamani.map((d, i) => (
          <button
            key={d.zi}
            type="button"
            onMouseEnter={() => setActiv(i)}
            onFocus={() => setActiv(i)}
            onClick={() => setActiv(activ === i ? null : i)}
            aria-label={`Săptămâna ${ziScurta(d.zi)}: gol de finanțare ${lei(d.gol)} lei`}
            className={`relative flex max-w-[72px] flex-1 self-stretch rounded-[3px] outline-none ${
              activ === i ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03] focus-visible:bg-black/[0.05]'
            }`}
          >
            <span
              className="absolute inset-x-0 rounded-[3px]"
              style={{
                background: d.gol >= 0 ? 'var(--serie-1)' : 'var(--serie-2)',
                top: d.gol >= 0 ? `${((sus - d.gol) / intindere) * 100}%` : `${linieZero}%`,
                height: `${Math.max((Math.abs(d.gol) / intindere) * 100, 1.5)}%`,
              }}
            />
          </button>
        ))}
      </div>

      <div className="mt-1.5 flex justify-center gap-2">
        {saptamani.map((d, i) => (
          <span key={`e-${d.zi}`} className={`max-w-[72px] flex-1 truncate text-center text-[11px] ${
            activ === i ? 'text-[var(--text)]' : 'text-[var(--text-3)]'
          }`}>
            {ziScurta(d.zi)}
          </span>
        ))}
      </div>

      {/* Tabelul: aceleași cifre, citibile fără mouse și fără culoare. */}
      <div className="mt-3 min-w-0 overflow-x-auto border-t border-[var(--linie)] pt-2">
        <table className="w-full min-w-[22rem] text-left text-xs">
          <thead>
            <tr className="text-[var(--text-3)]">
              <th className="py-1 pr-3 font-normal">Indicator</th>
              {saptamani.map((d) => (
                <th key={d.zi} className="py-1 pl-3 text-right font-normal">{ziScurta(d.zi)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-[var(--linie)]">
              <td className="py-1 pr-3 font-medium text-[var(--text)]">Gol de finanțare</td>
              {saptamani.map((d) => (
                <td key={d.zi} className="cifre py-1 pl-3 text-right font-medium">{lei(d.gol)}</td>
              ))}
            </tr>
            {RANDURI.map((r) => (
              <tr key={r.cheie} className="border-t border-[var(--linie)]">
                <td className="py-1 pr-3 text-[var(--text-2)]">{r.nume}</td>
                {saptamani.map((d) => (
                  <td key={d.zi} className="cifre py-1 pl-3 text-right text-[var(--text-2)]">
                    {r.cum(d[r.cheie] as number | null)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
