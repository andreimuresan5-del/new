// Cumpărările pe lună, pe locații.
//
// Bare suprapuse, nu alăturate: Astur și Drunken Rat se adună la ce cumpără
// firma, iar alăturate s-ar citi ca două serii care concurează. Înălțimea
// totală e cifra care contează; bucățile spun de unde vine.

import { useState } from 'react'
import type { LunaCumparari } from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

function luna(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', { month: 'short' })
}

export function CumparariLuni({ luni }: { luni: LunaCumparari[] }) {
  const [activ, setActiv] = useState<number | null>(null)

  if (luni.length === 0) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">
          Cumpărări pe lună: fără date încă. Vin din <code>purchases_month</code>.
        </p>
      </div>
    )
  }

  const maxim = Math.max(...luni.map((l) => l.total), 1)
  const l = activ != null ? luni[activ] : null

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">Facturi primite pe lună</p>
        <p className="text-xs text-[var(--text-3)]">0 → {lei(maxim)} lei</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-1)' }} />
          <span className="text-[var(--text-2)]">Astur</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-2)' }} />
          <span className="text-[var(--text-2)]">Drunken Rat</span>
        </span>
      </div>

      <div className="mt-2 h-6">
        {l ? (
          <p className="text-sm">
            <span className="text-[var(--text-2)]">{luna(l.zi)}</span>
            <span className="cifre ml-3 font-semibold">{lei(l.total)} lei</span>
            <span className="cifre ml-3 text-[var(--text-2)]">
              Astur {l.astur == null ? '—' : lei(l.astur)} · DR {l.dr == null ? '—' : lei(l.dr)}
            </span>
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">Treci peste o lună ca să-i vezi cifrele.</p>
        )}
      </div>

      <div className="mt-1 flex h-28 items-end justify-center gap-3" onMouseLeave={() => setActiv(null)}>
        {luni.map((d, i) => (
          <button
            key={d.zi}
            type="button"
            onMouseEnter={() => setActiv(i)}
            onFocus={() => setActiv(i)}
            onClick={() => setActiv(activ === i ? null : i)}
            aria-label={`${luna(d.zi)}: ${lei(d.total)} lei, Astur ${d.astur ?? 0}, Drunken Rat ${d.dr ?? 0}`}
            className={`flex max-w-[84px] flex-1 items-end self-stretch rounded-[3px] outline-none ${
              activ === i ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03] focus-visible:bg-black/[0.05]'
            }`}
          >
            {/* Un fir de fundal între bucăți, ca să se vadă unde se termină una. */}
            <span className="flex w-full flex-col justify-end gap-[2px]" style={{ height: `${Math.max((d.total / maxim) * 100, 2)}%` }}>
              {d.dr != null && d.dr > 0 && (
                <span className="w-full" style={{ height: `${(d.dr / d.total) * 100}%`, background: 'var(--serie-2)' }} />
              )}
              {d.astur != null && d.astur > 0 && (
                <span className="w-full rounded-b-[2px]" style={{ height: `${(d.astur / d.total) * 100}%`, background: 'var(--serie-1)' }} />
              )}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-1.5 flex justify-center gap-3">
        {luni.map((d, i) => (
          <span key={`e-${d.zi}`} className={`max-w-[84px] flex-1 truncate text-center text-[11px] ${
            activ === i ? 'text-[var(--text)]' : 'text-[var(--text-3)]'
          }`}>
            {luna(d.zi)}
          </span>
        ))}
      </div>
    </div>
  )
}
