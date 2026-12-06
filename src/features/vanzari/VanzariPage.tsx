// Tabul Vânzări.
//
// Două comutatoare sus — perioadă și locație — care filtrează tot ecranul.
// Perioada alege SURSA, nu doar ce se afișează: „Ieri" vine din raportul
// zilnic, „Săptămâna" din cel săptămânal, „Luna" din vânzările zilnice.
// O casetă scrisă într-un raport nu apare niciodată sub altă perioadă: un
// „−8,9% vs sâmbăta trecută" citit sub titlul „Luna" e o cifră greșită pe care
// n-o prinde nimeni.

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Markdown } from '../cfo/Markdown'
import { valoare } from '../cfo/Casete'
import type { Caseta as CasetaT, Severity } from '../cfo/api'
import { perioada as perioadaScrisa } from '../cfo/ui'
import { azi } from '../metrici/api'
import { GraficVanzari } from './GraficVanzari'
import {
  LOCATII_ALEGERE, PERIOADE, casetaLocatiei, numeLocatie, serieOptSaptamani,
  tintaZilnica, useVanzari, type AlegereLocatie, type CifraMare, type Perioada,
} from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

const BANDA: Record<Severity, string> = {
  green: 'var(--bun)', yellow: 'var(--atentie)', red: 'var(--grav)',
}

interface Sectiune {
  titlu: string
  casete: { id: string; doarSaptamanal?: boolean; seAduna?: boolean }[]
  // Casetele `delivery-<locație>` din raportul zilnic: întârzieri și timpi de
  // pregătire, nu lei. Nu se adună și n-au ce căuta sub Săptămâna sau Luna.
  problemeLivrare?: boolean
}

// Casetele marcate `doarSaptamanal` nu se scriu în raportul zilnic: prânz vs
// seară, top/flop și bar/bucătărie se calculează pe o săptămână. Lipsa lor la
// „Ieri" nu e o gaură, e calendarul — și se scrie ca atare.
const SECTIUNI: Sectiune[] = [
  {
    titlu: 'De ce',
    casete: [
      { id: 'vz-canale' },
      { id: 'vz-volum-bon' },
      { id: 'vz-pranz-seara', doarSaptamanal: true },
    ],
  },
  {
    titlu: 'Ce vindem',
    casete: [
      { id: 'vz-top-flop', doarSaptamanal: true },
      { id: 'vz-bar-bucatarie', doarSaptamanal: true },
    ],
  },
  {
    titlu: 'Scurgeri',
    casete: [
      { id: 'vz-protocol' },
      // În lei, deci grupul se poate compune din locații când agentul n-a
      // trimis rândul pe grup.
      { id: 'vz-delivery-net', seAduna: true },
    ],
    problemeLivrare: true,
  },
]

function Comutator<T extends string | number>({
  optiuni, ales, alege, eticheta,
}: {
  optiuni: { cheie: T; nume: string }[]
  ales: T
  alege: (v: T) => void
  eticheta: string
}) {
  return (
    <div className="flex rounded-lg border border-[var(--linie)] bg-[var(--card)] p-0.5" role="group" aria-label={eticheta}>
      {optiuni.map((o) => (
        <button
          key={String(o.cheie)}
          type="button"
          onClick={() => alege(o.cheie)}
          aria-pressed={ales === o.cheie}
          className={`rounded-[6px] px-3 py-1.5 text-sm font-medium transition-colors ${
            ales === o.cheie
              ? 'bg-[var(--accent)] text-white'
              : 'text-[var(--text-2)] hover:bg-black/[0.05]'
          }`}
        >
          {o.nume}
        </button>
      ))}
    </div>
  )
}

function CifraMarePe({ c }: { c: CifraMare }) {
  const [deschis, setDeschis] = useState(false)
  const areDetalii = !!c.details_md?.trim()
  const banda = c.light ? BANDA[c.light] : 'var(--linie-tare)'

  const diferenta: string[] = []
  if (typeof c.delta_abs === 'number' && Number.isFinite(c.delta_abs)) {
    diferenta.push(`${c.delta_abs >= 0 ? '↑' : '↓'} ${valoare(Math.abs(c.delta_abs), c.unit)}`)
  }
  if (typeof c.delta_pct === 'number' && Number.isFinite(c.delta_pct)) {
    diferenta.push(`${c.delta_pct < 0 ? '−' : '+'}${nr0.format(Math.abs(Math.round(c.delta_pct)))}%`)
  }
  if (c.delta_label) diferenta.push(c.delta_label)

  const continut = (
    <>
      <span className="cifre block text-[44px] font-bold leading-none tracking-tight">
        {c.value == null ? 'fără date încă' : valoare(c.value, c.unit)}
      </span>
      {/* Diferența e scrisă neutru: banda poartă starea. Altfel o lună peste
          țintă dar sub luna trecută arăta „↓ −9%" cu verde, și se citea pe dos. */}
      {diferenta.length > 0 && (
        <span className="cifre mt-2.5 block text-base font-semibold text-[var(--text-2)]">
          {diferenta.join(' · ')}
        </span>
      )}
      <span className="mt-2 block text-sm text-[var(--text)]">{c.verdict}</span>
      <span className="mt-2 block text-xs text-[var(--text-3)]">
        {c.sursa}
        {areDetalii && (deschis ? ' · ascunde ▴' : ' · detalii ▾')}
      </span>
    </>
  )

  return (
    <div className="relative overflow-hidden rounded-[14px] border border-[var(--linie)] bg-[var(--card)]">
      <span aria-hidden className="absolute bottom-4 left-0 top-4 w-1 rounded-r" style={{ background: banda }} />
      {areDetalii ? (
        <button type="button" onClick={() => setDeschis(!deschis)} aria-expanded={deschis}
          className="block w-full px-5 py-5 pl-6 text-left">
          {continut}
        </button>
      ) : (
        <div className="px-5 py-5 pl-6">{continut}</div>
      )}
      {deschis && areDetalii && (
        <div className="mx-5 mb-5 ml-6 border-t border-[var(--linie)] pt-3">
          <Markdown text={c.details_md!} />
        </div>
      )}
    </div>
  )
}

function CasetaMica({ c, peGrup }: { c: CasetaT; peGrup: boolean }) {
  const [deschis, setDeschis] = useState(false)
  const areDetalii = !!c.details_md?.trim()
  const continut = (
    <>
      <span className="block text-[13px] text-[var(--text-2)]">{c.title}</span>
      <span className="cifre mt-1.5 block text-[26px] font-bold leading-none tracking-tight">
        {valoare(c.value, c.unit)}
      </span>
      <span className="mt-2 block text-sm text-[var(--text)]">{c.verdict}</span>
      {peGrup && (
        <span className="mt-1.5 block text-xs" style={{ color: 'var(--atentie-text)' }}>
          cifra e pe grup — agentul n-a scris-o pe locație
        </span>
      )}
      {areDetalii && (
        <span className="mt-1.5 block text-xs text-[var(--text-3)]">
          {deschis ? 'ascunde ▴' : 'detalii ▾'}
        </span>
      )}
    </>
  )
  return (
    <li className="relative flex flex-col overflow-hidden rounded-[14px] border border-[var(--linie)] bg-[var(--card)]">
      <span aria-hidden className="absolute bottom-3.5 left-0 top-3.5 w-1 rounded-r" style={{ background: BANDA[c.light] }} />
      {areDetalii ? (
        <button type="button" onClick={() => setDeschis(!deschis)} aria-expanded={deschis}
          className="block w-full flex-1 px-4 py-4 pl-5 text-left">{continut}</button>
      ) : (
        <div className="flex-1 px-4 py-4 pl-5">{continut}</div>
      )}
      {deschis && areDetalii && (
        <div className="mx-4 mb-4 ml-5 border-t border-[var(--linie)] pt-3">
          <Markdown text={c.details_md!} />
        </div>
      )}
    </li>
  )
}

function Lipsa({ text }: { text: string }) {
  return (
    <li className="flex items-center rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-4">
      <p className="text-sm text-[var(--text-2)]">{text}</p>
    </li>
  )
}

export function VanzariPage() {
  const [params, setParams] = useSearchParams()
  const perioada = (PERIOADE.find((p) => p.cheie === params.get('p'))?.cheie ?? 'saptamana') as Perioada
  const locParam = params.get('l')
  const locatie: AlegereLocatie = locParam === '1' ? 1 : locParam === '2' ? 2 : 'grup'

  function pune(cheie: 'p' | 'l', v: string) {
    const noi = new URLSearchParams(params)
    noi.set(cheie, v)
    setParams(noi, { replace: true })
  }

  const { raport, zilnic, cifra, metrici, tinte, seIncarca } = useVanzari(perioada, locatie)
  const nume = numeLocatie(locatie)

  const { zile, notaAnTrecut } = serieOptSaptamani(metrici, locatie)
  const tintaZi = tintaZilnica(tinte, locatie, azi())

  // Problemele de livrare din raportul zilnic (întârzieri, timpi) stau sub
  // Scurgeri doar la „Ieri": sunt procente și minute, nu lei, deci nu se adună
  // și n-au corespondent săptămânal.
  const problemeLivrare = perioada !== 'ieri' ? [] : (raport?.cards ?? [])
    .filter((c) => c.id === 'delivery' || /^delivery-/.test(c.id))
    .filter((c) => locatie === 'grup' || c.location_id == null || c.location_id === locatie)

  // Grupul unei casete în lei, compus din locații când lipsește rândul pe grup.
  function adunatPeGrup(id: string): CasetaT | null {
    const bucati = (raport?.cards ?? []).filter(
      (c) => (c.id === `${id}-astur` || c.id === `${id}-dr`) && c.unit === 'RON',
    )
    if (bucati.length === 0) return null
    return {
      id,
      title: bucati[0].title.replace(/\s*·?\s*(Astur|Drunken Rat|DR)\s*$/i, '').trim() || id,
      unit: 'RON',
      value: bucati.reduce((s, c) => s + c.value, 0),
      light: bucati.some((c) => c.light === 'red') ? 'red'
        : bucati.some((c) => c.light === 'yellow') ? 'yellow' : 'green',
      verdict: bucati.map((c) => `${c.title}: ${c.verdict}`).join(' · '),
      details_md: bucati.map((c) => `**${c.title}**\n\n${c.details_md ?? '—'}`).join('\n\n'),
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Vânzări</h1>
        <Link to="/meniul-zilei" className="text-sm font-medium text-[var(--text-2)] underline hover:text-[var(--text)]">
          Meniul zilei
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Comutator eticheta="Perioada" optiuni={PERIOADE} ales={perioada} alege={(v) => pune('p', v)} />
        <Comutator eticheta="Locația" optiuni={LOCATII_ALEGERE} ales={locatie}
          alege={(v) => pune('l', String(v))} />
      </div>

      {seIncarca && (
        <div className="mt-5 h-40 rounded-[14px] border border-[var(--linie)] bg-[var(--card)]" />
      )}

      {!seIncarca && (
        <>
          <div className="mt-5">
            {cifra ? <CifraMarePe c={cifra} /> : (
              <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-5 py-6">
                <p className="text-sm text-[var(--text-2)]">
                  {perioada === 'saptamana'
                    ? 'Nu există încă un raport săptămânal.'
                    : 'fără date încă'}
                  {perioada === 'saptamana' && zilnic && (
                    <>
                      {' '}Ultimul raport e cel zilnic, de {perioadaScrisa(zilnic.period_start, zilnic.period_end)} —{' '}
                      <button type="button" onClick={() => pune('p', 'ieri')} className="underline">
                        vezi-l la „Ieri"
                      </button>.
                    </>
                  )}
                </p>
              </div>
            )}
          </div>

          <div className="mt-4">
            <GraficVanzari zile={zile} tinta={tintaZi} numeLocatie={nume} nota={notaAnTrecut} />
          </div>

          {perioada === 'luna' && (
            <p className="mt-6 text-sm text-[var(--text-2)]">
              Luna se calculează din vânzările zilnice. Casetele de mai jos se scriu în
              rapoartele zilnic și săptămânal — alege „Ieri" sau „Săptămâna" ca să le vezi.
            </p>
          )}

          {SECTIUNI.map((s) => {
            const randuri = s.casete.map(({ id, doarSaptamanal, seAduna }) => {
              const gasit = casetaLocatiei(raport, id, locatie)
              if (gasit && !(gasit.peGrup && locatie !== 'grup')) {
                return <CasetaMica key={id} c={gasit.c} peGrup={false} />
              }
              if (seAduna && locatie === 'grup') {
                const adunat = adunatPeGrup(id)
                if (adunat) return <CasetaMica key={id} c={adunat} peGrup={false} />
              }
              if (gasit) return <CasetaMica key={id} c={gasit.c} peGrup={gasit.peGrup} />
              if (perioada === 'ieri' && doarSaptamanal) {
                return <Lipsa key={id} text="vine în raportul de luni" />
              }
              return <Lipsa key={id} text="fără date încă" />
            })
            if (s.problemeLivrare) {
              for (const c of problemeLivrare) {
                randuri.push(<CasetaMica key={c.id} c={c} peGrup={false} />)
              }
            }
            return (
              <section key={s.titlu} className="mt-7">
                <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                  {s.titlu}
                </h2>
                <ul className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{randuri}</ul>
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}
