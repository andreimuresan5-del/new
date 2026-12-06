// Meniul zilei pe zilele lucrătoare: porții și marjă, două săptămâni alăturate.
//
// Porțiile și marja NU stau pe același desen cu două axe. O a doua axă se
// scalează independent, iar locul unde linia taie barele e ales de scară, nu de
// date: se citește „marja a scăzut sub porții" acolo unde nu s-a întâmplat
// nimic. Stau una sub alta, pe aceleași zile, aceleași coloane — se citesc
// împreună, dar fiecare pe scara ei, scrisă.

import { useState } from 'react'
import type { ZiMz } from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const pct = (v: number) => `${nr1.format(v).replace(',0', '')}%`

function ziScurta(zi: string): string {
  const [, l, z] = zi.split('-')
  return `${z}.${l}`
}

export function GraficMz({ zile, numeLocatie }: { zile: ZiMz[]; numeLocatie: string }) {
  const [activ, setActiv] = useState<number | null>(null)

  const areCeva = zile.some((z) => z.acum != null || z.anterior != null)
  if (!areCeva) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">
          Porții de meniul zilei · {numeLocatie}: fără date încă.
        </p>
      </div>
    )
  }

  const maxBucati = Math.max(...zile.map((z) => Math.max(z.acum ?? 0, z.anterior ?? 0)), 1)
  const marje = zile.flatMap((z) => [z.marjaAcum, z.marjaAnterior]).filter((v): v is number => v != null)
  const areMarja = marje.length > 0
  // Marja stă într-o bandă îngustă — 51–56%. De la zero, toate zilele ies o
  // linie dreaptă și nu se vede nimic. Linia nu promite o bază la zero, cum ar
  // face o bară, deci scara pleacă de la minim, scrisă lângă ea.
  const marjaMin = areMarja ? Math.min(...marje) : 0
  const marjaMax = areMarja ? Math.max(...marje) : 1
  const marjaJos = marjaMin - Math.max((marjaMax - marjaMin) * 0.25, 0.5)
  const marjaSus = marjaMax + Math.max((marjaMax - marjaMin) * 0.25, 0.5)

  const z = activ != null ? zile[activ] : null

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">
          Porții de meniul zilei · {numeLocatie} · luni–vineri
        </p>
        <p className="text-xs text-[var(--text-3)]">0 → {nr0.format(Math.ceil(maxBucati))} porții</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-1)' }} />
          <span className="text-[var(--text-2)]">săptămâna asta</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'var(--serie-2)' }} />
          <span className="text-[var(--text-2)]">săptămâna trecută</span>
        </span>
      </div>

      <div className="mt-2 h-6">
        {z ? (
          <p className="text-sm">
            <span className="text-[var(--text-2)]">{z.nume}</span>
            <span className="cifre ml-3 font-semibold">
              {z.acum == null ? 'fără date' : `${nr0.format(z.acum)} porții`}
            </span>
            {z.marjaAcum != null && (
              <span className="cifre ml-2 text-[var(--text-2)]">· marjă {pct(z.marjaAcum)}</span>
            )}
            <span className="cifre ml-3 text-[var(--text-3)]">
              {ziScurta(z.ziTrecuta)}: {z.anterior == null ? 'fără date' : `${nr0.format(z.anterior)}`}
              {z.marjaAnterior != null ? ` · ${pct(z.marjaAnterior)}` : ''}
            </span>
          </p>
        ) : (
          <p className="text-xs text-[var(--text-3)]">Treci peste o zi ca să-i vezi cifrele.</p>
        )}
      </div>

      {/* Porțiile */}
      <div className="mt-1 flex h-32 items-end gap-2" onMouseLeave={() => setActiv(null)}>
        {zile.map((d, i) => (
          <button
            key={d.zi}
            type="button"
            onMouseEnter={() => setActiv(i)}
            onFocus={() => setActiv(i)}
            onClick={() => setActiv(activ === i ? null : i)}
            aria-label={`${d.nume}: ${d.acum ?? 'fără date'} porții, săptămâna trecută ${d.anterior ?? 'fără date'}`}
            className={`flex flex-1 items-end gap-[3px] self-stretch rounded-[3px] px-1 outline-none ${
              activ === i ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03] focus-visible:bg-black/[0.05]'
            }`}
          >
            <span
              className="flex-1 rounded-t-[2px]"
              style={{
                height: `${((d.acum ?? 0) / maxBucati) * 100}%`,
                background: 'var(--serie-1)',
                minHeight: d.acum == null ? 0 : 2,
              }}
            />
            <span
              className="flex-1 rounded-t-[2px]"
              style={{
                height: `${((d.anterior ?? 0) / maxBucati) * 100}%`,
                background: 'var(--serie-2)',
                minHeight: d.anterior == null ? 0 : 2,
              }}
            />
          </button>
        ))}
      </div>

      {/* Marja, pe aceleași coloane, dar pe scara ei */}
      {areMarja && (
        <>
          <div className="mt-3 flex items-baseline justify-between">
            <p className="text-[13px] text-[var(--text-2)]">Marjă</p>
            <p className="text-xs text-[var(--text-3)]">{pct(marjaMin)} → {pct(marjaMax)}</p>
          </div>
          <div className="relative mt-1 h-20" onMouseLeave={() => setActiv(null)}>
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-full w-full" aria-hidden>
              {([['marjaAcum', 'var(--serie-1)'], ['marjaAnterior', 'var(--serie-2)']] as const).map(
                ([camp, culoare]) => {
                  const y = (v: number) => 40 - ((v - marjaJos) / (marjaSus - marjaJos)) * 40
                  const puncte = zile
                    .map((d, i) => ({ v: d[camp], x: (i + 0.5) * (100 / zile.length) }))
                    .filter((p): p is { v: number; x: number } => p.v != null)
                  if (puncte.length === 0) return null
                  const cale = puncte
                    .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${y(p.v).toFixed(1)}`)
                    .join(' ')
                  return (
                    <g key={camp}>
                      {puncte.length > 1 && (
                        <path d={cale} fill="none" stroke={culoare} strokeWidth={2}
                          vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                      )}
                    </g>
                  )
                },
              )}
            </svg>
            {/* Punctele stau în HTML, nu în SVG: desenul e întins pe lățime
                (preserveAspectRatio „none"), iar un cerc desenat acolo ar ieși
                ovală. Tot aici sunt și zonele de atins. */}
            <div className="absolute inset-0 flex">
              {zile.map((d, i) => (
                <button key={`m-${d.zi}`} type="button" tabIndex={-1}
                  aria-label={`${d.nume}: marjă ${d.marjaAcum == null ? 'fără date' : pct(d.marjaAcum)}`}
                  onMouseEnter={() => setActiv(i)}
                  className="relative flex-1">
                  {([['marjaAcum', 'var(--serie-1)'], ['marjaAnterior', 'var(--serie-2)']] as const).map(
                    ([camp, culoare]) => d[camp] == null ? null : (
                      <span
                        key={camp}
                        className="absolute h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                        style={{
                          left: '50%',
                          top: `${(1 - (d[camp]! - marjaJos) / (marjaSus - marjaJos)) * 100}%`,
                          background: culoare,
                        }}
                      />
                    ),
                  )}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Zilele, cu sărbătorile scrise dedesubt */}
      <div className="mt-1.5 flex gap-2">
        {zile.map((d, i) => (
          <div key={`e-${d.zi}`} className="min-w-0 flex-1 text-center">
            <p className={`truncate text-[11px] ${activ === i ? 'text-[var(--text)]' : 'text-[var(--text-3)]'}`}>
              {d.nume}
            </p>
            {(d.sarbatoare || d.sarbatoareTrecuta) && (
              <p className="truncate text-[10px]" style={{ color: 'var(--atentie-text)' }}
                title={[
                  d.sarbatoare ? `${ziScurta(d.zi)}: ${d.sarbatoare}` : null,
                  d.sarbatoareTrecuta ? `${ziScurta(d.ziTrecuta)}: ${d.sarbatoareTrecuta}` : null,
                ].filter(Boolean).join(' · ')}>
                {d.sarbatoare
                  ? `${ziScurta(d.zi)} ${d.sarbatoare}`
                  : `${ziScurta(d.ziTrecuta)} ${d.sarbatoareTrecuta}`}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
