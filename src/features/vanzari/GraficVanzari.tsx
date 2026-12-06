// Vânzările pe zi, opt săptămâni, cu anul trecut și ținta.
//
// Barele pleacă de la zero: e vânzarea zilei, o mărime, nu un sold care
// oscilează în jurul unei valori mari. Anul trecut e o linie subțire, nu bare —
// e termen de comparație, nu a doua măsurătoare de citit zi cu zi. Ținta e
// punctată, ca să nu fie confundată cu date.

import { useState } from 'react'
import type { ZiGrafic } from './api'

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

const L = 560
const H = 150

export function GraficVanzari({
  zile, tinta, numeLocatie, nota,
}: {
  zile: ZiGrafic[]
  tinta: { valoare: number; nume: string } | null
  numeLocatie: string
  nota?: string | null
}) {
  const [activ, setActiv] = useState<number | null>(null)

  const cuValori = zile.filter((z) => z.acum != null)
  if (cuValori.length < 2) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">
          Vânzări pe zi · {numeLocatie}: fără date încă
          {cuValori.length === 1 ? ' (o singură zi măsurată)' : ''}.
        </p>
      </div>
    )
  }

  const areAnTrecut = zile.some((z) => z.anTrecut != null)
  const maxim = Math.max(
    ...zile.map((z) => Math.max(z.acum ?? 0, z.anTrecut ?? 0)),
    tinta?.valoare ?? 0,
    1,
  )
  const y = (v: number) => H - (v / maxim) * H
  const pas = L / zile.length
  const latime = Math.max(pas - 2.5, 1.5)

  // Anul trecut se desenează ca linie întreruptă acolo unde lipsesc zile:
  // o linie continuă peste un gol ar inventa vânzări care n-au fost măsurate.
  const segmente: string[] = []
  let curent: string[] = []
  zile.forEach((z, i) => {
    if (z.anTrecut == null) {
      if (curent.length > 1) segmente.push(curent.join(' '))
      curent = []
      return
    }
    curent.push(`${curent.length ? 'L' : 'M'}${(i * pas + pas / 2).toFixed(1)} ${y(z.anTrecut).toFixed(1)}`)
  })
  if (curent.length > 1) segmente.push(curent.join(' '))

  const z = activ != null ? zile[activ] : null

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">
          Vânzări fără TVA pe zi · {numeLocatie} · 8 săptămâni
        </p>
        <p className="text-xs text-[var(--text-3)]">0 → {lei(maxim)} lei</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-1)' }} />
          <span className="text-[var(--text-2)]">anul ăsta</span>
        </span>
        {areAnTrecut && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4" style={{ background: 'var(--serie-2)' }} />
            <span className="text-[var(--text-2)]">anul trecut</span>
          </span>
        )}
        {tinta && (
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-4"
              style={{ backgroundImage: 'repeating-linear-gradient(to right, var(--text-3) 0 3px, transparent 3px 6px)' }}
            />
            <span className="text-[var(--text-2)]">{tinta.nume} · {lei(tinta.valoare)} lei</span>
          </span>
        )}
      </div>

      <div className="mt-2 h-6">
        {z ? (
          <p className="text-sm">
            <span className="text-[var(--text-2)]">{ziLunga(z.zi)}</span>
            <span className="cifre ml-3 font-semibold">
              {z.acum == null ? 'fără date' : `${lei(z.acum)} lei`}
            </span>
            {z.anTrecut != null && (
              <span className="cifre ml-3 text-[var(--text-2)]">
                anul trecut {lei(z.anTrecut)}
              </span>
            )}
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">Treci peste o zi ca să-i vezi cifrele.</p>
        )}
      </div>

      <svg
        viewBox={`0 0 ${L} ${H}`}
        className="mt-1 h-36 w-full"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Vânzări pe zi la ${numeLocatie}, ultimele 8 săptămâni`}
        onMouseLeave={() => setActiv(null)}
      >
        {zile.map((d, i) => (
          d.acum == null ? null : (
            <rect
              key={`b-${d.zi}`}
              x={i * pas + (pas - latime) / 2}
              y={y(d.acum)}
              width={latime}
              height={Math.max(H - y(d.acum), 1)}
              rx={1.5}
              fill="var(--serie-1)"
              opacity={activ == null || activ === i ? 1 : 0.45}
            />
          )
        ))}

        {segmente.map((d, i) => (
          <path key={`a-${i}`} d={d} fill="none" stroke="var(--serie-2)" strokeWidth={2}
            vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        ))}

        {tinta && (
          <line
            x1={0} x2={L} y1={y(tinta.valoare)} y2={y(tinta.valoare)}
            stroke="var(--text-3)" strokeWidth={1.5} strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* Zonele de atins sunt mai late decât barele: o bară de 7px nu se
            nimerește cu degetul. */}
        {zile.map((d, i) => (
          <rect
            key={`h-${d.zi}`}
            x={i * pas} y={0} width={pas} height={H}
            fill="transparent"
            onMouseEnter={() => setActiv(i)}
            onClick={() => setActiv(activ === i ? null : i)}
          />
        ))}
      </svg>

      <div className="mt-1.5 flex justify-between text-[11px] text-[var(--text-3)]">
        <span>{ziLunga(zile[0].zi)}</span>
        <span>{ziLunga(zile[zile.length - 1].zi)}</span>
      </div>

      {nota && <p className="mt-2 text-xs text-[var(--text-2)]">{nota}</p>}
    </div>
  )
}
