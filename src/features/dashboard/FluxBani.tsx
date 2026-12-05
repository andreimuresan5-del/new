import { useState } from 'react'
import type { ZiFlux } from './api'

// Banii intrați și ieșiți, zi de zi.
//
// Forma: bare în jurul liniei de zero — intrările în sus, plățile în jos. E
// aceeași mărime (lei) pe o singură axă, deci se compară direct; un grafic cu
// două scale ar minți despre raport.
//
// Culorile sunt cele două serii, nu stări. Plățile NU sunt roșii: salariile și
// furnizorii nu sunt o nenorocire, iar roșul e păstrat pentru alerte. Portocaliul
// stă sub pragul de contrast pe fundal alb, deci seriile își poartă valorile
// scrise lângă nume, iar cifrele exacte se pot deschide ca tabel.

const lei0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

function scurt(v: number): string {
  if (Math.abs(v) >= 1000) return `${lei0.format(Math.round(v / 1000))}k`
  return lei0.format(Math.round(v))
}

function ziScurta(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit' })
}

function ziLunga(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', {
    weekday: 'short', day: '2-digit', month: 'short',
  })
}

export function FluxBani({ zile }: { zile: ZiFlux[] }) {
  const [activ, setActiv] = useState<number | null>(null)
  const [tabel, setTabel] = useState(false)

  const maxim = Math.max(1, ...zile.map((z) => Math.max(z.intrari, z.iesiri)))
  const totalIn = zile.reduce((s, z) => s + z.intrari, 0)
  const totalOut = zile.reduce((s, z) => s + z.iesiri, 0)
  const net = totalIn - totalOut

  const z = activ != null ? zile[activ] : null

  return (
    <div className="rounded-xl border border-[var(--linie)] bg-[var(--card)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">Mișcările din bancă</h2>
          <p className="mt-0.5 text-xs text-[var(--text-3)]">
            Ultimele {zile.length} de zile, fără transferurile între conturile firmei
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTabel((v) => !v)}
          className="shrink-0 rounded-md border border-[var(--linie)] px-2.5 py-1 text-xs font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)] hover:text-[var(--text)]"
        >
          {tabel ? 'Vezi graficul' : 'Vezi cifrele'}
        </button>
      </div>

      {/* Legenda poartă și totalurile: seriile sunt numite și în cifre, nu doar
          în culoare. */}
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
        <span className="flex items-baseline gap-2">
          <span className="h-2.5 w-2.5 shrink-0 translate-y-[1px] rounded-[2px] bg-[var(--serie-1)]" />
          <span className="text-xs text-[var(--text-2)]">Intrate</span>
          <span className="cifre text-sm font-semibold">{lei0.format(totalIn)} lei</span>
        </span>
        <span className="flex items-baseline gap-2">
          <span className="h-2.5 w-2.5 shrink-0 translate-y-[1px] rounded-[2px] bg-[var(--serie-2)]" />
          <span className="text-xs text-[var(--text-2)]">Plătite</span>
          <span className="cifre text-sm font-semibold">{lei0.format(totalOut)} lei</span>
        </span>
        <span className="flex items-baseline gap-2">
          <span className="text-xs text-[var(--text-2)]">Net</span>
          <span className="cifre text-sm font-semibold">
            {net < 0 ? '−' : ''}{lei0.format(Math.abs(net))} lei
          </span>
        </span>
      </div>

      {tabel ? (
        <div className="mt-4 max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[var(--card)]">
              <tr className="text-left text-xs text-[var(--text-3)]">
                <th className="py-1.5 font-medium">Ziua</th>
                <th className="py-1.5 text-right font-medium">Intrate</th>
                <th className="py-1.5 text-right font-medium">Plătite</th>
              </tr>
            </thead>
            <tbody>
              {[...zile].reverse().map((d) => (
                <tr key={d.zi} className="border-t border-[var(--linie)]">
                  <td className="py-1.5 text-[var(--text-2)]">{ziLunga(d.zi)}</td>
                  <td className="cifre py-1.5 text-right">{d.intrari ? lei0.format(d.intrari) : '—'}</td>
                  <td className="cifre py-1.5 text-right">{d.iesiri ? lei0.format(d.iesiri) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {/* Panoul de valori stă deasupra graficului, nu plutește peste bare:
              pe telefon un tooltip care urmărește degetul acoperă exact ce ții apăsat. */}
          <div className="mt-4 flex h-10 items-center">
            {z ? (
              <p className="text-sm">
                <span className="text-[var(--text-2)]">{ziLunga(z.zi)}</span>
                <span className="cifre ml-3 font-semibold text-[var(--serie-1)]">
                  +{lei0.format(z.intrari)} lei
                </span>
                <span className="cifre ml-3 font-semibold text-[var(--serie-2)]">
                  −{lei0.format(z.iesiri)} lei
                </span>
              </p>
            ) : (
              <p className="text-xs text-[var(--text-3)]">Treci peste o zi ca să vezi cifrele ei.</p>
            )}
          </div>

          <div className="mt-1 flex h-44 items-stretch gap-[2px]" onMouseLeave={() => setActiv(null)}>
            {zile.map((d, i) => {
              const sus = (d.intrari / maxim) * 100
              const jos = (d.iesiri / maxim) * 100
              const selectat = activ === i
              return (
                <button
                  key={d.zi}
                  type="button"
                  onMouseEnter={() => setActiv(i)}
                  onFocus={() => setActiv(i)}
                  onClick={() => setActiv(selectat ? null : i)}
                  aria-label={`${ziLunga(d.zi)}: intrate ${lei0.format(d.intrari)} lei, plătite ${lei0.format(d.iesiri)} lei`}
                  className={`group relative flex min-w-0 flex-1 flex-col rounded-[3px] outline-none ${
                    selectat ? 'bg-black/[0.04]' : 'hover:bg-black/[0.03] focus-visible:bg-black/[0.04]'
                  }`}
                >
                  <span className="flex flex-1 flex-col justify-end">
                    <span
                      className="w-full rounded-t-[3px] bg-[var(--serie-1)]"
                      style={{ height: `${sus}%` }}
                    />
                  </span>
                  <span className="h-px w-full shrink-0 bg-[var(--linie-tare)]" />
                  <span className="flex flex-1 flex-col">
                    <span
                      className="w-full rounded-b-[3px] bg-[var(--serie-2)]"
                      style={{ height: `${jos}%` }}
                    />
                  </span>
                </button>
              )
            })}
          </div>

          {/* Doar primul și ultimul reper: o etichetă pe fiecare zi ar fi ilizibilă. */}
          <div className="mt-1.5 flex justify-between text-[11px] text-[var(--text-3)]">
            <span>{ziScurta(zile[0]?.zi ?? '')}</span>
            <span>
              maxim pe zi {scurt(maxim)} lei
            </span>
            <span>{ziScurta(zile[zile.length - 1]?.zi ?? '')}</span>
          </div>
        </>
      )}
    </div>
  )
}
