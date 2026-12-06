// Intrări și ieșiri pe săptămâni.
//
// Barele cresc în sus și în jos de la aceeași linie: banii care intră și cei
// care ies sunt direcții, nu două mărimi care se adună. Sub fiecare pereche
// stă netul, fiindcă el e cifra pe care o reține cineva.
//
// Transferurile marcate ca interne sunt scoase: mutarea banilor între două
// conturi legate nu e nici încasare, nici plată, dar ar umfla ambele coloane.
// Banii aduși din BT și BRD rămân intrări, fiindcă acele conturi nu sunt încă
// legate — pentru tablou, ei chiar vin din afară.

import { useState } from 'react'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

export interface SaptamanaFlux {
  luni: string
  intrari: number
  iesiri: number
}

function eticheta(luni: string): string {
  const d = new Date(`${luni}T12:00:00Z`)
  const s = new Date(d.getTime() + 6 * 86_400_000)
  const zi = (x: Date) => `${String(x.getUTCDate()).padStart(2, '0')}.${String(x.getUTCMonth() + 1).padStart(2, '0')}`
  return `${zi(d)}–${zi(s)}`
}

export function GraficFlux({ saptamani }: { saptamani: SaptamanaFlux[] }) {
  const [activ, setActiv] = useState<number | null>(null)

  if (saptamani.length === 0) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">Intrări și ieșiri: fără tranzacții încă.</p>
      </div>
    )
  }

  const maxim = Math.max(...saptamani.flatMap((s) => [s.intrari, s.iesiri]), 1)
  const s = activ != null ? saptamani[activ] : null

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">Intrări și ieșiri pe săptămâni</p>
        <p className="text-xs text-[var(--text-3)]">±{lei(maxim)} lei · fără transferurile interne</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'rgba(43,108,184,.75)' }} />
          <span className="text-[var(--text-2)]">intrate</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'rgba(224,106,38,.75)' }} />
          <span className="text-[var(--text-2)]">plătite</span>
        </span>
      </div>

      <div className="mt-2 h-6">
        {s ? (
          <p className="text-sm">
            <span className="text-[var(--text-2)]">{eticheta(s.luni)}</span>
            <span className="cifre ml-3 font-semibold">
              {s.intrari - s.iesiri >= 0 ? '+' : '−'}{lei(Math.abs(s.intrari - s.iesiri))} lei
            </span>
            <span className="cifre ml-2 text-[var(--text-2)]">
              intrate {lei(s.intrari)} · plătite {lei(s.iesiri)}
            </span>
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">Treci peste o săptămână ca să-i vezi cifrele.</p>
        )}
      </div>

      <div className="relative mt-1 h-32">
        <div className="flex h-full items-stretch justify-center gap-3">
          {saptamani.map((d, i) => (
            <button
              key={d.luni}
              type="button"
              onMouseEnter={() => setActiv(i)}
              onFocus={() => setActiv(i)}
              onClick={() => setActiv(activ === i ? null : i)}
              aria-label={`${eticheta(d.luni)}: intrate ${lei(d.intrari)} lei, plătite ${lei(d.iesiri)} lei`}
              onMouseLeave={() => setActiv(null)}
              className={`relative max-w-[90px] flex-1 rounded-[3px] outline-none ${
                activ === i ? 'bg-black/[0.04]' : 'hover:bg-black/[0.03] focus-visible:bg-black/[0.04]'
              }`}
            >
              <span
                className="absolute inset-x-1 bottom-1/2 rounded-t-[3px]"
                style={{ height: `${(d.intrari / maxim) * 50}%`, background: 'rgba(43,108,184,.75)' }}
              />
              <span
                className="absolute inset-x-1 top-1/2 rounded-b-[3px]"
                style={{ height: `${(d.iesiri / maxim) * 50}%`, background: 'rgba(224,106,38,.75)' }}
              />
            </button>
          ))}
        </div>
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[var(--linie-tare)]" />
      </div>

      <div className="mt-1.5 flex justify-center gap-3">
        {saptamani.map((d, i) => (
          <span key={`e-${d.luni}`} className={`max-w-[90px] flex-1 truncate text-center text-[11px] ${
            activ === i ? 'text-[var(--text)]' : 'text-[var(--text-3)]'
          }`}>
            {eticheta(d.luni)}
          </span>
        ))}
      </div>
    </div>
  )
}
