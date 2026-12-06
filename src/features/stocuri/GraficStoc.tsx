// Valoarea stocului pe săptămâni, cu partea care stă peste ținte.
//
// O singură bară pe săptămână, nu două alăturate: „peste țintă" e o bucată din
// stocul total, nu o a doua măsurătoare. Alăturate s-ar citi ca două lucruri
// care se adună, și ar ieși un stoc de o dată și jumătate.

import { useState } from 'react'
import type { SaptamanaStoc } from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

function saptamana(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', { day: '2-digit', month: 'short' })
}

export function GraficStoc({ saptamani, numeLocatie }: { saptamani: SaptamanaStoc[]; numeLocatie: string }) {
  const [activ, setActiv] = useState<number | null>(null)

  if (saptamani.length === 0) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">
          Valoarea stocului · {numeLocatie}: fără date încă.
        </p>
      </div>
    )
  }

  const maxim = Math.max(...saptamani.map((s) => s.total), 1)
  const arePeste = saptamani.some((s) => s.pesteTinta != null)
  const s = activ != null ? saptamani[activ] : null

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">
          Valoarea stocului · {numeLocatie} · pe săptămâni
        </p>
        <p className="text-xs text-[var(--text-3)]">0 → {lei(maxim)} lei</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-1)' }} />
          <span className="text-[var(--text-2)]">stoc total</span>
        </span>
        {arePeste && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-2)' }} />
            <span className="text-[var(--text-2)]">din care, peste ținte</span>
          </span>
        )}
      </div>

      <div className="mt-2 h-6">
        {s ? (
          <p className="text-sm">
            <span className="text-[var(--text-2)]">săptămâna {saptamana(s.zi)}</span>
            <span className="cifre ml-3 font-semibold">{lei(s.total)} lei</span>
            {s.pesteTinta != null && (
              <span className="cifre ml-2 text-[var(--text-2)]">· {lei(s.pesteTinta)} peste ținte</span>
            )}
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">
            {saptamani.length} {saptamani.length === 1 ? 'măsurătoare' : 'măsurători'} · treci peste una ca să-i vezi cifrele
          </p>
        )}
      </div>

      {/* Lățimea barei e plafonată: o singură săptămână întinsă pe tot cardul
          arată ca un perete, nu ca o măsurătoare. */}
      <div className="mt-1 flex h-28 items-end justify-center gap-2" onMouseLeave={() => setActiv(null)}>
        {saptamani.map((d, i) => (
          <button
            key={d.zi}
            type="button"
            onMouseEnter={() => setActiv(i)}
            onFocus={() => setActiv(i)}
            onClick={() => setActiv(activ === i ? null : i)}
            aria-label={`Săptămâna ${saptamana(d.zi)}: ${lei(d.total)} lei stoc${d.pesteTinta != null ? `, din care ${lei(d.pesteTinta)} peste ținte` : ''}`}
            className={`flex max-w-[72px] flex-1 items-end self-stretch rounded-[3px] outline-none ${
              activ === i ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03] focus-visible:bg-black/[0.05]'
            }`}
          >
            <span
              className="relative w-full overflow-hidden rounded-t-[3px]"
              style={{ height: `${Math.max((d.total / maxim) * 100, 2)}%`, background: 'var(--serie-1)' }}
            >
              {d.pesteTinta != null && d.total > 0 && (
                <span
                  className="absolute inset-x-0 bottom-0"
                  style={{
                    height: `${Math.min((d.pesteTinta / d.total) * 100, 100)}%`,
                    background: 'var(--serie-2)',
                  }}
                />
              )}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-1.5 flex justify-center gap-2">
        {saptamani.map((d, i) => (
          <span key={`e-${d.zi}`} className={`max-w-[72px] flex-1 truncate text-center text-[11px] ${
            activ === i ? 'text-[var(--text)]' : 'text-[var(--text-3)]'
          }`}>
            {saptamana(d.zi)}
          </span>
        ))}
      </div>
    </div>
  )
}
