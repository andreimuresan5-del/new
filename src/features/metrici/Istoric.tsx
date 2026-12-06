// Istoricul unei singure cifre, zi de zi.
//
// O singură serie, deci nicio legendă: titlul spune ce e. Barele cresc de la
// linia de jos, nu de la zero absolut — altfel un sold bancar de 400k face ca
// variațiile de 10k să fie invizibile; de-aceea scrie dedesubt între ce și ce
// se întinde scara.

import { useState } from 'react'
import { serie, type Metrica } from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function scurt(v: number, unit: 'RON' | 'pct' | 'weeks'): string {
  if (unit === 'pct') return `${nr1.format(v).replace(',0', '')}%`
  if (unit === 'weeks') return `${nr1.format(v).replace(',0', '')} săpt.`
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

function ziScurta(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit' })
}

function ziLunga(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', {
    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
  })
}

export function Istoric({
  randuri, metric, locatie, nume, de_la, pana_la, unit = 'RON', baza = 'zero',
}: {
  randuri: Metrica[]
  metric: string
  locatie: number | null | 'grup'
  nume: string
  de_la: string
  pana_la: string
  unit?: 'RON' | 'pct' | 'weeks'
  // `zero`: bara arată cât s-a vândut în ziua aia — trebuie să plece de jos.
  // `minim`: un sold care stă în jurul a 400k; de la zero n-ai vedea nimic.
  baza?: 'zero' | 'minim'
}) {
  const [activ, setActiv] = useState<number | null>(null)
  const zile = serie(randuri, metric, de_la, pana_la, locatie)

  if (zile.length < 2) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">
          {nume}: prea puține măsurători ca să aibă sens un grafic
          {zile.length === 1 ? ' (una singură)' : ''}.
        </p>
      </div>
    )
  }

  const valori = zile.map((z) => z.valoare)
  const max = Math.max(...valori)
  const min = Math.min(...valori)
  const dinZero = baza === 'zero' && min >= 0
  const jos = dinZero ? 0 : min
  const intindere = Math.max(max - jos, 1)

  const z = activ != null ? zile[activ] : null

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <p className="text-[13px] text-[var(--text-2)]">{nume}</p>

      <div className="mt-2 flex h-6 items-center">
        {z ? (
          <p className="text-sm">
            <span className="text-[var(--text-2)]">{ziLunga(z.zi)}</span>
            <span className="cifre ml-3 font-semibold">{scurt(z.valoare, unit)}</span>
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">
            {zile.length} {zile.length === 1 ? 'măsurătoare' : 'măsurători'} · treci peste una ca să-i vezi cifra
          </p>
        )}
      </div>

      <div className="mt-1 flex h-28 items-end gap-[2px]" onMouseLeave={() => setActiv(null)}>
        {zile.map((d, i) => {
          const h = ((d.valoare - jos) / intindere) * 100
          const selectat = activ === i
          return (
            <button
              key={d.zi}
              type="button"
              onMouseEnter={() => setActiv(i)}
              onFocus={() => setActiv(i)}
              onClick={() => setActiv(selectat ? null : i)}
              aria-label={`${ziLunga(d.zi)}: ${scurt(d.valoare, unit)}`}
              className={`flex min-w-0 flex-1 items-end self-stretch rounded-[3px] outline-none ${
                selectat ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03] focus-visible:bg-black/[0.05]'
              }`}
            >
              <span
                className="w-full rounded-t-[2px] bg-[var(--serie-1)]"
                style={{ height: `${Math.max(h, 1.5)}%` }}
              />
            </button>
          )
        })}
      </div>

      <div className="mt-1.5 flex justify-between text-[11px] text-[var(--text-3)]">
        <span>{ziScurta(zile[0].zi)}</span>
        <span>
          {dinZero ? `0 → ${scurt(max, unit)}` : `${scurt(min, unit)} → ${scurt(max, unit)}`}
        </span>
        <span>{ziScurta(zile[zile.length - 1].zi)}</span>
      </div>
    </div>
  )
}
