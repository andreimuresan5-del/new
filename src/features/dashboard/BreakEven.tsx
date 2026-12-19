// Bara de break-even: unde stă luna față de zero.
//
// Zero e la mijloc, iar distanța până la marcator spune cât de departe suntem
// de acoperirea costurilor. Culoarea e de STARE — pierdere sau profit — deci
// nu stă singură: cifra e scrisă mare deasupra marcatorului, cu semnul ei.
//
// Scara e simetrică dinadins. Una care s-ar potrivi după valoare ar face ca o
// pierdere de 2k și una de 20k să arate la fel de departe de zero, iar bara
// și-ar schimba înțelesul de la o zi la alta.

import { useState } from 'react'
import { LOCATII } from '../cfo/api'
import { Comutator } from '../cfo/bucati'
import { inceputDeLuna, ultima, valoareaZilei, type Metrica } from '../metrici/api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

function cuSemn(v: number): string {
  return `${v >= 0 ? '+' : '−'}${lei(Math.abs(v))} lei`
}

function ziScurta(zi: string): string {
  return `${zi.slice(8, 10)}.${zi.slice(5, 7)}`
}

export type AlegereLocatie = 'grup' | 1 | 2

const LOCATII_ALEGERE: { cheie: AlegereLocatie; nume: string }[] = [
  { cheie: 'grup', nume: 'Grup' },
  { cheie: 1, nume: 'Astur' },
  { cheie: 2, nume: 'DR' },
]

// Lista stă în `cfo/catalog.ts`, lângă celelalte, ca endpointul de stare să
// raporteze exact ce cere pagina.
export { METRICI_BE } from '../cfo/catalog'

export interface StareBreakEven {
  rezultatLuna: number
  zi: string
  rezultatZi: number | null
  pragZi: number | null
  pragLuna: number | null
  scara: number
  serie: { zi: string; valoare: number }[]
}

export function stareaBreakEven(
  randuri: Metrica[], locatie: AlegereLocatie,
): StareBreakEven | null {
  const loc = locatie === 'grup' ? 'grup' : locatie
  const mtd = ultima(randuri, 'be_result_mtd', loc)
  if (!mtd) return null

  // Toate cifrele se iau din ACEEAȘI zi ca poziția de pe bară. Altfel „ieri"
  // de sub bară ar putea fi din altă zi decât luna de deasupra ei.
  const laZi = (metric: string) => valoareaZilei(randuri, metric, mtd.zi, loc)

  // Pragurile lunii se scriu pe 1 ale lunii, nu în fiecare zi.
  const prima = inceputDeLuna(mtd.zi)
  const pragLuna = valoareaZilei(randuri, 'be_revenue_month', prima, loc)
    ?? ultima(randuri, 'be_revenue_month', loc)?.valoare ?? null
  const fixLuna = valoareaZilei(randuri, 'be_fixed_month', prima, loc)
    ?? ultima(randuri, 'be_fixed_month', loc)?.valoare ?? null

  // Jumătate de bară. Costurile fixe dau o scară stabilă pe toată luna; cele
  // 10% sunt cât se poate citi o abatere fără ca marcatorul să iasă din bară
  // în prima zi proastă.
  const scara = Math.max(Math.abs(mtd.valoare) * 1.5, (fixLuna ?? 0) * 0.1, 1)

  const serie = [...new Set(
    randuri.filter((m) => m.metric === 'be_result_mtd' && m.day >= prima && m.day <= mtd.zi).map((m) => m.day),
  )].sort()
    .map((zi) => ({ zi, valoare: valoareaZilei(randuri, 'be_result_mtd', zi, loc) }))
    .filter((x): x is { zi: string; valoare: number } => x.valoare != null)

  return {
    rezultatLuna: mtd.valoare,
    zi: mtd.zi,
    rezultatZi: laZi('be_result_day'),
    pragZi: laZi('be_revenue_day'),
    pragLuna,
    scara,
    serie,
  }
}

function MiniGrafic({ serie, scara }: { serie: { zi: string; valoare: number }[]; scara: number }) {
  if (serie.length < 2) {
    return (
      <p className="mt-3 border-t border-[var(--linie)] pt-3 text-sm text-[var(--text-2)]">
        Prea puține zile ca să aibă sens un grafic.
      </p>
    )
  }
  const maxim = Math.max(...serie.map((s) => Math.abs(s.valoare)), scara * 0.2)
  return (
    <div className="mt-3 border-t border-[var(--linie)] pt-3">
      <p className="text-[13px] text-[var(--text-2)]">
        Rezultatul lunii, zi de zi · {lei(-maxim)} → {lei(maxim)} lei
      </p>
      <div className="relative mt-2 h-24">
        <div className="flex h-full items-stretch gap-[2px]">
          {serie.map((s) => {
            const h = (Math.abs(s.valoare) / maxim) * 50
            const pozitiv = s.valoare >= 0
            return (
              <div key={s.zi} className="relative flex-1" title={`${ziScurta(s.zi)}: ${cuSemn(s.valoare)}`}>
                <span
                  className="absolute inset-x-0 rounded-[2px]"
                  style={{
                    height: `${Math.max(h, 1)}%`,
                    [pozitiv ? 'bottom' : 'top']: '50%',
                    background: pozitiv ? 'rgba(47,138,76,.55)' : 'rgba(200,55,45,.5)',
                  }}
                />
              </div>
            )
          })}
        </div>
        {/* Linia lui zero, o dată peste tot graficul: desenată pe fiecare
            coloană, rămânea ascunsă sub bare. */}
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[var(--linie-tare)]" />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-[var(--text-3)]">
        <span>{ziScurta(serie[0].zi)}</span>
        <span>{ziScurta(serie[serie.length - 1].zi)}</span>
      </div>
    </div>
  )
}

export function BreakEven({ randuri }: { randuri: Metrica[] }) {
  const [locatie, setLocatie] = useState<AlegereLocatie>('grup')
  const [deschis, setDeschis] = useState(false)
  const s = stareaBreakEven(randuri, locatie)

  const antet = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="text-[13px] text-[var(--text-2)]">
        Față de break-even
        {locatie !== 'grup' && ` · ${LOCATII[locatie]}`}
      </p>
      <Comutator
        eticheta="Locația pentru bara de break-even"
        optiuni={LOCATII_ALEGERE}
        ales={locatie}
        alege={setLocatie}
      />
    </div>
  )

  if (!s) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] p-4">
        {antet}
        <p className="mt-3 text-sm text-[var(--text-2)]">
          fără date încă — vine din <code>be_result_mtd</code>, scris zilnic de agent.
        </p>
      </div>
    )
  }

  // Poziția marcatorului, în procente. Peste scară rămâne la capăt, dar cifra
  // scrisă deasupra spune adevărul: bara nu minte prin tăiere, doar se oprește.
  const poz = Math.min(Math.max(50 + (s.rezultatLuna / s.scara) * 50, 0), 100)
  const peste = Math.abs(s.rezultatLuna) > s.scara
  const pozEticheta = Math.min(Math.max(poz, 14), 86)
  const pierdere = s.rezultatLuna < 0

  const subBara = [
    s.rezultatZi != null ? `Ieri: ${cuSemn(s.rezultatZi)}` : null,
    s.pragZi != null ? `Prag: ${lei(s.pragZi)} lei vânzări/zi` : null,
    s.pragLuna != null ? `Prag lună: ${lei(s.pragLuna)}` : null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      {antet}

      <button
        type="button"
        onClick={() => setDeschis(!deschis)}
        aria-expanded={deschis}
        className="mt-3 block w-full text-left"
      >
        {/* Cifra stă deasupra marcatorului, nu într-un colț: ochiul o citește
            în același loc în care citește poziția. */}
        <div className="relative h-9">
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap text-center"
            style={{ left: `${pozEticheta}%` }}
          >
            <span className="block text-[11px] text-[var(--text-3)]">Luna până ieri</span>
            <span
              className="cifre block text-[22px] font-bold leading-tight tracking-tight"
              style={{ color: pierdere ? 'var(--grav-text)' : 'var(--bun-text)' }}
            >
              {cuSemn(s.rezultatLuna)}
            </span>
          </span>
        </div>

        {/* Banda e subțire și palidă dinadins. Restul tabloului e alb cu linii
            fine, iar culoarea apare doar ca o dungă pe marginea casetelor: o
            bară lată, în culori pline, ar fi singurul bloc de culoare din
            ecran și ar trage ochiul de la cifre. Informația o poartă cifra și
            marcatorul; banda spune doar în ce parte. */}
        <div className="relative mt-2 h-1.5">
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 w-1/2 rounded-l-full"
            style={{ background: 'linear-gradient(to right, rgba(200,55,45,.55) 0%, rgba(224,106,38,.34) 55%, rgba(201,138,0,.18) 100%)' }}
          />
          <span
            aria-hidden
            className="absolute inset-y-0 right-0 w-1/2 rounded-r-full"
            style={{ background: 'linear-gradient(to right, rgba(47,138,76,.18) 0%, rgba(47,138,76,.40) 55%, rgba(47,138,76,.62) 100%)' }}
          />
          {/* Linia lui zero: unde se acoperă costurile. */}
          <span aria-hidden className="absolute inset-y-[-4px] left-1/2 w-px -translate-x-1/2 bg-[var(--linie-tare)]" />
          {/* Marcatorul e singurul lucru închis la culoare de pe bandă — acolo
              trebuie să cadă ochiul. Conturul de culoarea cardului îl desprinde
              de bandă fără să-l îngroașe. */}
          <span
            className="absolute inset-y-[-5px] w-[3px] -translate-x-1/2 rounded-full bg-[var(--text)] ring-2 ring-[var(--card)]"
            style={{ left: `${poz}%` }}
            role="img"
            aria-label={`Luna până ieri: ${cuSemn(s.rezultatLuna)}, pe o scară de ±${lei(s.scara)} lei`}
          />
        </div>

        <div className="mt-2 flex justify-between text-[11px] text-[var(--text-3)]">
          <span>−{lei(s.scara)}</span>
          <span>break-even</span>
          <span>+{lei(s.scara)}</span>
        </div>

        {subBara && <p className="mt-2 text-sm text-[var(--text-2)]">{subBara}</p>}
        <p className="mt-1 text-xs text-[var(--text-3)]">
          la {ziScurta(s.zi)}
          {peste && ' · marcatorul e la capăt: cifra trece de scară'}
          {' · '}{deschis ? 'ascunde graficul ▴' : 'vezi pe zile ▾'}
        </p>
      </button>

      {deschis && <MiniGrafic serie={s.serie} scara={s.scara} />}
    </div>
  )
}
