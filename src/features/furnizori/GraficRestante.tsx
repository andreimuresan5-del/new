// Restanțele în timp, cu partea veche de peste 30 de zile.
//
// „Peste 30 de zile" e o bucată din restanță, nu o a doua datorie — de aceea
// stă în interiorul barei, nu lângă ea.

import { useState } from 'react'
import type { MasuratoareRestante } from './api'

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

export function GraficRestante({ masuratori }: { masuratori: MasuratoareRestante[] }) {
  const [activ, setActiv] = useState<number | null>(null)

  if (masuratori.length === 0) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">Istoricul restanțelor: fără date încă.</p>
      </div>
    )
  }

  const maxim = Math.max(...masuratori.map((m) => m.total), 1)
  const arePeste = masuratori.some((m) => m.peste30 != null)
  const m = activ != null ? masuratori[activ] : null

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">Restanțe către furnizori</p>
        <p className="text-xs text-[var(--text-3)]">0 → {lei(maxim)} lei</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-1)' }} />
          <span className="text-[var(--text-2)]">restant total</span>
        </span>
        {arePeste && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-2)' }} />
            <span className="text-[var(--text-2)]">din care, peste 30 de zile</span>
          </span>
        )}
      </div>

      <div className="mt-2 h-6">
        {m ? (
          <p className="text-sm">
            <span className="text-[var(--text-2)]">{ziScurta(m.zi)}</span>
            <span className="cifre ml-3 font-semibold">{lei(m.total)} lei</span>
            {m.peste30 != null && (
              <span className="cifre ml-2 text-[var(--text-2)]">· {lei(m.peste30)} peste 30 de zile</span>
            )}
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">
            {masuratori.length} {masuratori.length === 1 ? 'măsurătoare' : 'măsurători'} · treci peste una ca să-i vezi cifrele
          </p>
        )}
      </div>

      <div className="mt-1 flex h-28 items-end justify-center gap-2" onMouseLeave={() => setActiv(null)}>
        {masuratori.map((d, i) => (
          <button
            key={d.zi}
            type="button"
            onMouseEnter={() => setActiv(i)}
            onFocus={() => setActiv(i)}
            onClick={() => setActiv(activ === i ? null : i)}
            aria-label={`${ziScurta(d.zi)}: ${lei(d.total)} lei restant${d.peste30 != null ? `, din care ${lei(d.peste30)} peste 30 de zile` : ''}`}
            className={`flex max-w-[72px] flex-1 items-end self-stretch rounded-[3px] outline-none ${
              activ === i ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03] focus-visible:bg-black/[0.05]'
            }`}
          >
            <span
              className="relative w-full overflow-hidden rounded-t-[3px]"
              style={{ height: `${Math.max((d.total / maxim) * 100, 2)}%`, background: 'var(--serie-1)' }}
            >
              {d.peste30 != null && d.total > 0 && (
                <span
                  className="absolute inset-x-0 bottom-0"
                  style={{ height: `${Math.min((d.peste30 / d.total) * 100, 100)}%`, background: 'var(--serie-2)' }}
                />
              )}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-1.5 flex justify-center gap-2">
        {masuratori.map((d, i) => (
          <span key={`e-${d.zi}`} className={`max-w-[72px] flex-1 truncate text-center text-[11px] ${
            activ === i ? 'text-[var(--text)]' : 'text-[var(--text-3)]'
          }`}>
            {ziScurta(d.zi)}
          </span>
        ))}
      </div>
    </div>
  )
}
