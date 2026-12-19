// Zilele de stoc pe gestiuni, ca bare orizontale cu linia țintei.
//
// Bare orizontale, nu verticale: numele gestiunilor sunt cuvinte, iar scrise
// sub bare verticale s-ar roti sau s-ar tăia. Ținta e o linie verticală peste
// toate barele, la locul ei pe scară — se vede dintr-o privire cât trece
// fiecare peste, fără să citești cifre.
//
// Culoarea e de STARE, deci nu stă singură: fiecare bară își scrie zilele și
// ținta în cifre, iar cele peste țintă poartă și cuvântul.

import type { BaraGestiune } from './api'
import { invechireaZilei, ziDeAzi } from '../cfo/invechire'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

const BANDA: Record<BaraGestiune['stare'], string> = {
  green: 'var(--bun)', yellow: 'var(--atentie)', red: 'var(--grav)',
}
const SCRIS: Record<BaraGestiune['stare'], string> = {
  green: 'var(--bun-text)', yellow: 'var(--atentie-text)', red: 'var(--grav-text)',
}

function zile(v: number): string {
  return `${nr0.format(Math.round(v))} ${Math.round(v) === 1 ? 'zi' : 'zile'}`
}

export function GestiuniBare({ bare }: { bare: BaraGestiune[] }) {
  if (bare.length === 0) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">Zile de stoc pe gestiuni: fără date încă.</p>
      </div>
    )
  }

  const maxim = Math.max(...bare.map((b) => Math.max(b.zile, b.tinta, b.warn)))
  // Puțin aer la dreapta, ca bara cea mai lungă să nu se termine fix în margine.
  const scara = maxim * 1.08
  // Cea mai veche zi dintre bare: destul ca una rămasă în urmă să fie spusă.
  const zi = bare.map((b) => b.zi).sort()[0]
  // Zilele de stoc se scriu zilnic (verificat: 14 zile din 14 în `cfo_metrics`),
  // deci pragul e cel zilnic. Fără rândul ăsta, bare de acum o săptămână arată
  // exact ca cele de azi-dimineață.
  const invechit = invechireaZilei(zi, 'zilnic', ziDeAzi()).eticheta

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">Zile de stoc pe gestiuni</p>
        <p className="text-xs text-[var(--text-3)]">
          la {zi.split('-').reverse().join('.')} · linia subțire e ținta
        </p>
      </div>
      {invechit && (
        <p className="mt-1.5 text-xs font-semibold" style={{ color: 'var(--atentie-text)' }}>
          {invechit}
        </p>
      )}

      <ul className="mt-3 space-y-2.5">
        {bare.map((b) => {
          const latime = Math.max((b.zile / scara) * 100, 1)
          const laTinta = (b.tinta / scara) * 100
          const peste = b.zile > b.tinta
          return (
            <li key={b.cheie}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm">{b.nume}</span>
                <span className="cifre shrink-0 text-sm font-semibold" style={{ color: peste ? SCRIS[b.stare] : 'var(--text)' }}>
                  {zile(b.zile)}
                  <span className="ml-1.5 font-normal text-[var(--text-3)]">din {b.tinta}</span>
                </span>
              </div>
              <div className="relative mt-1 h-5 rounded-[4px] bg-black/[0.04]">
                <span
                  className="absolute inset-y-0 left-0 rounded-[4px]"
                  style={{ width: `${latime}%`, background: BANDA[b.stare] }}
                />
                <span
                  aria-hidden
                  className="absolute inset-y-[-2px] w-[2px] rounded-full bg-[var(--text)]"
                  style={{ left: `${laTinta}%` }}
                  title={`Ținta: ${b.tinta} zile`}
                />
              </div>
              {peste && (
                <p className="mt-0.5 text-xs" style={{ color: SCRIS[b.stare] }}>
                  {zile(b.zile - b.tinta)} peste țintă
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
