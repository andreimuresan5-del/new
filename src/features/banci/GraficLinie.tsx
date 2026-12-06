// Cât e tras din linia de credit, zi de zi.
//
// O linie, nu bare: suma trasă e o stare care se schimbă, nu o cantitate pe zi
// care se adună. Vârfurile poartă eticheta a ce le-a produs — altfel graficul
// arată că urcă, dar nu și de ce.

import { useState } from 'react'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

function ziLunga(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', {
    weekday: 'short', day: '2-digit', month: 'short',
  })
}

export interface ZiLinie {
  zi: string
  trasa: number
  nota: string | null
}

const L = 560
const H = 110

export function GraficLinie({ zile, limita }: { zile: ZiLinie[]; limita: number | null }) {
  const [activ, setActiv] = useState<number | null>(null)

  if (zile.length < 2) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">
          Linia de credit, zi de zi: fără date încă. Vine din <code>credit_line_drawn</code>.
        </p>
      </div>
    )
  }

  const maxim = Math.max(...zile.map((z) => z.trasa), 1)
  const y = (v: number) => H - (v / maxim) * H
  const x = (i: number) => (i / (zile.length - 1)) * L

  const cale = zile.map((z, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(z.trasa).toFixed(1)}`).join(' ')
  const sub = `${cale} L${L} ${H} L0 ${H} Z`
  const z = activ != null ? zile[activ] : null
  const varfuri = zile.map((v, i) => ({ v, i })).filter((p) => p.v.nota)

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">Tras din linia de credit, zi de zi</p>
        <p className="text-xs text-[var(--text-3)]">
          0 → {lei(maxim)} lei{limita ? ` · limită ${lei(limita)}` : ''}
        </p>
      </div>

      <div className="mt-2 h-6">
        {z ? (
          <p className="text-sm">
            <span className="text-[var(--text-2)]">{ziLunga(z.zi)}</span>
            <span className="cifre ml-3 font-semibold">{lei(z.trasa)} lei</span>
            {z.nota && <span className="ml-2 text-[var(--text-2)]">· {z.nota}</span>}
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">Treci peste o zi ca să-i vezi cifra.</p>
        )}
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${L} ${H}`} className="mt-1 h-28 w-full" preserveAspectRatio="none"
          role="img" aria-label="Suma trasă din linia de credit, zi de zi"
          onMouseLeave={() => setActiv(null)}
        >
          <path d={sub} fill="rgba(43,108,184,.10)" />
          <path d={cale} fill="none" stroke="var(--serie-1)" strokeWidth={2}
            vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          {varfuri.map(({ i }) => (
            <line key={`v-${i}`} x1={x(i)} x2={x(i)} y1={0} y2={H}
              stroke="var(--linie-tare)" strokeWidth={1} strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke" />
          ))}
          {zile.map((d, i) => (
            <rect
              key={d.zi}
              x={Math.max(x(i) - L / zile.length / 2, 0)} y={0}
              width={L / zile.length} height={H} fill="transparent"
              onMouseEnter={() => setActiv(i)}
              onClick={() => setActiv(activ === i ? null : i)}
            />
          ))}
        </svg>

        {/* Adnotările stau în HTML, nu în SVG: desenul e întins pe lățime, iar
            un text pus acolo s-ar deforma odată cu el. */}
        {varfuri.map(({ v, i }) => (
          <span
            key={`e-${i}`}
            className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--card)] px-1.5 text-[10px] font-medium text-[var(--text-2)] ring-1 ring-[var(--linie)]"
            style={{
              left: `${Math.min(Math.max((i / (zile.length - 1)) * 100, 10), 90)}%`,
            }}
          >
            {v.nota}
          </span>
        ))}
      </div>

      <div className="mt-1.5 flex justify-between text-[11px] text-[var(--text-3)]">
        <span>{ziLunga(zile[0].zi)}</span>
        <span>{ziLunga(zile[zile.length - 1].zi)}</span>
      </div>
    </div>
  )
}
