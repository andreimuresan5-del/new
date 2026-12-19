// Tabul Furnizori.
//
// Fără comutator de locație: datoriile sunt ale firmei, nu ale unei locații.
// Sus cât e restant, sub el de când, apoi cine și când, iar la urmă planul de
// plată pe săptămâni — în ordinea în care se pun întrebările.

import { useState } from 'react'
import { CasetaMica, CifraMarePe, Lipsa } from '../cfo/bucati'
import { etichetaCasetei } from '../cfo/invechire'
import { Markdown } from '../cfo/Markdown'
import { perioadaCasetei, sursaRaportului } from '../cfo/caseteProaspete'
import { azi as ziDeAzi } from '../metrici/api'
import { VechimeBara } from './VechimeBara'
import { GraficRestante } from './GraficRestante'
import { GraficFinantare } from './GraficFinantare'
import { CumparariLuni } from './CumparariLuni'
import { useFurnizori, type CasetaCuRaport, type CifreTermene, type SaptamanaPlan } from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Titlul unei secțiuni, cu perioada casetei în dreapta: casetele vin din
// rapoarte diferite (`furnizori` se scrie și zilnic, `furnizori-plan` doar
// săptămânal), deci trebuie să se vadă că nu sunt din aceeași perioadă.
function Titlu({ text, x }: { text: string; x: CasetaCuRaport | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
        {text}
      </h2>
      {x && <span className="text-xs text-[var(--text-3)]">{perioadaCasetei(x.raport)}</span>}
    </div>
  )
}

// O casetă întinsă, cu tabelele deschise. Harta furnizorilor și termenele nu
// sunt o cifră cu o explicație ascunsă dedesubt: tabelele SUNT conținutul.
function CasetaIntinsa({ x, titlu }: { x: CasetaCuRaport | null; titlu: string }) {
  if (!x) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">{titlu}: fără date încă.</p>
      </div>
    )
  }
  const c = x.c
  return (
    <div className="min-w-0 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">{c.title}</p>
        <p className="cifre text-sm font-semibold">
          {c.unit === 'RON' ? `${nr0.format(Math.round(c.value))} lei` : c.value}
        </p>
      </div>
      <p className="mt-0.5 text-xs text-[var(--text-3)]">{perioadaCasetei(x.raport)}</p>
      <p className="mt-1 text-sm">{c.verdict}</p>
      {c.details_md && (
        <div className="mt-3 border-t border-[var(--linie)] pt-3">
          <Markdown text={c.details_md} />
        </div>
      )}
    </div>
  )
}

// Cifrele mici de sub termene. Ce lipsește nu se scrie deloc — sunt detalii
// pe lângă o casetă care poartă deja cifra, nu goluri de umplut.
function CifreMici({ c }: { c: CifreTermene }) {
  const bucati: string[] = []
  if (c.dpoReal != null) {
    bucati.push(c.dpoContract != null
      ? `Plătim în ${nr1.format(c.dpoReal).replace(',0', '')} zile, față de ${nr1.format(c.dpoContract).replace(',0', '')} pe factură`
      : `Plătim în ${nr1.format(c.dpoReal).replace(',0', '')} zile`)
  }
  if (c.platitInainte != null) {
    bucati.push(`plătit înainte de scadență ~${nr0.format(Math.round(c.platitInainte))} lei`)
  }
  if (bucati.length === 0) return null
  return <p className="mt-2 text-sm text-[var(--text-2)]">{bucati.join(' · ')}</p>
}

function Plan({ saptamani, acum, brut }: {
  saptamani: SaptamanaPlan[] | null
  acum: number
  brut: string | undefined
}) {
  const [deschis, setDeschis] = useState(false)
  // Tabelul n-a putut fi citit: se arată așa cum l-a scris agentul. Mai bine
  // textul lui decât o listă construită pe jumătate.
  if (!saptamani) {
    return brut
      ? <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4"><Markdown text={brut} /></div>
      : <Lipsa text="fără date încă" />
  }

  return (
    <div className="space-y-2">
      {saptamani.map((s, i) => {
        const eAcum = i === acum
        return (
          <div
            key={s.eticheta + i}
            className={`rounded-[14px] border bg-[var(--card)] px-4 py-3.5 ${
              eAcum ? 'border-[var(--accent)]' : 'border-[var(--linie)]'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-sm font-semibold">
                {s.eticheta}
                {eAcum && (
                  <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-white">
                    săptămâna asta
                  </span>
                )}
              </p>
              {s.total && <p className="cifre text-sm font-bold">{s.total} lei</p>}
            </div>
            <ul className="mt-2 space-y-1">
              {s.randuri.map((r, j) => (
                <li key={j} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 text-[var(--text-2)]">{r.ce}</span>
                  <span className="cifre shrink-0">{r.lei}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      {brut && (
        <>
          <button
            type="button"
            onClick={() => setDeschis(!deschis)}
            className="text-xs font-medium text-[var(--text-2)] underline hover:text-[var(--text)]"
          >
            {deschis ? 'ascunde nota agentului' : 'nota agentului'}
          </button>
          {deschis && (
            <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
              <Markdown text={brut} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function FurnizoriPage() {
  const azi = ziDeAzi()
  const {
    cifra, stoc, vechimeCaseta, altele, harta, termene, cumparari, cumparariAstur,
    cumparariDr, luni, cifre, top, scadente, plan, saptamani, acum, vechime,
    restante, finantare, seIncarca,
  } = useFurnizori(azi)

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">Furnizori</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">
        Cât e de plătit, către cine, și de când. Datoriile sunt ale firmei, nu ale unei locații.
      </p>

      {seIncarca && <div className="mt-5 h-40 rounded-[14px] border border-[var(--linie)] bg-[var(--card)]" />}

      {!seIncarca && (
        <>
          <div className="mt-5">
            {cifra ? (
              <CifraMarePe c={{
                value: cifra.c.value, unit: cifra.c.unit,
                delta_abs: cifra.c.delta_abs ?? null, delta_pct: cifra.c.delta_pct ?? null,
                delta_label: cifra.c.delta_label ?? null,
                verdict: cifra.c.verdict, light: cifra.c.light, details_md: cifra.c.details_md,
                sursa: `din raportul de ${perioadaCasetei(cifra.raport)}`,
                invechit: etichetaCasetei(cifra.raport),
              }} />
            ) : (
              <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-5 py-6">
                <p className="text-sm text-[var(--text-2)]">
                  Agentul n-a scris încă o casetă de restanțe.
                </p>
              </div>
            )}
          </div>

          {/* Golul de finanțare, imediat sub restanță: cele două se citesc
              împreună. Se desenează cu CifraMarePe, singura care arată și
              delta_abs, și delta_label — caseta le poartă pe amândouă. */}
          {stoc && (
            <section className="mt-5">
              <Titlu text="Furnizori vs stoc" x={stoc} />
              <div className="mt-2.5">
                <CifraMarePe c={{
                  value: stoc.c.value, unit: stoc.c.unit,
                  delta_abs: stoc.c.delta_abs ?? null, delta_pct: stoc.c.delta_pct ?? null,
                  delta_label: stoc.c.delta_label ?? null,
                  verdict: stoc.c.verdict, light: stoc.c.light, details_md: stoc.c.details_md,
                  sursa: sursaRaportului(stoc.raport),
                  invechit: etichetaCasetei(stoc.raport),
                }} />
              </div>
            </section>
          )}

          {vechimeCaseta && (
            <section className="mt-7">
              <Titlu text="Vechimea restanțelor" x={vechimeCaseta} />
              <ul className="mt-2.5">
                <CasetaMica c={vechimeCaseta.c} peGrup={false}
                  invechit={etichetaCasetei(vechimeCaseta.raport)} />
              </ul>
            </section>
          )}

          <section className="mt-7">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                Harta furnizorilor
              </h2>
              {cifre.furnizoriRosii != null && (
                <p className="text-sm text-[var(--text-2)]">
                  {nr0.format(cifre.furnizoriRosii)} în roșu
                </p>
              )}
            </div>
            <div className="mt-2.5">
              <CasetaIntinsa x={harta} titlu="Harta furnizorilor" />
            </div>
          </section>

          <section className="mt-7">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
              Termene de plată
            </h2>
            <div className="mt-2.5">
              <CasetaIntinsa x={termene} titlu="Termene de plată" />
            </div>
            <CifreMici c={cifre} />
          </section>

          <section className="mt-7">
            <Titlu text="Cumpărări" x={cumparari} />
            <div className="mt-2.5">
              <CumparariLuni luni={luni} />
            </div>
            <ul className="mt-3 grid gap-3 sm:grid-cols-3">
              {([cumparari, cumparariAstur, cumparariDr] as const).map((x, i) => (
                x ? <CasetaMica key={x.c.id} c={x.c} peGrup={false}
                    invechit={etichetaCasetei(x.raport)} />
                  : <Lipsa key={`gol-${i}`} text="fără date încă" />
              ))}
            </ul>
          </section>

          <section className="mt-7">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
              Vechime
            </h2>
            <div className="mt-2.5">
              <VechimeBara v={vechime} />
            </div>
          </section>

          <div className="mt-7 grid gap-x-3 gap-y-6 sm:grid-cols-2">
            <section>
              <Titlu text="Cine" x={top} />
              <ul className="mt-2.5">
                {top ? <CasetaMica c={top.c} peGrup={false} invechit={etichetaCasetei(top.raport)} />
                  : <Lipsa text="fără date încă" />}
              </ul>
            </section>
            <section>
              <Titlu text="Când" x={scadente} />
              <ul className="mt-2.5">
                {scadente ? <CasetaMica c={scadente.c} peGrup={false} invechit={etichetaCasetei(scadente.raport)} />
                  : <Lipsa text="fără date încă" />}
              </ul>
            </section>
          </div>

          <section className="mt-7">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                Plan de plată
              </h2>
              {plan && <p className="text-sm text-[var(--text-2)]">{plan.c.verdict}</p>}
            </div>
            <div className="mt-2.5">
              <Plan saptamani={saptamani} acum={acum} brut={plan?.c.details_md} />
            </div>
          </section>

          <section className="mt-7">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
              Istoric
            </h2>
            <div className="mt-2.5">
              <GraficRestante masuratori={restante} />
            </div>
            <div className="mt-3">
              <GraficFinantare saptamani={finantare} />
            </div>
          </section>

          {/* Orice casetă de furnizori pe care pagina n-o așază anume. Stă la
              coadă, în ordinea primită. Fără secțiunea asta, o casetă nouă
              trimisă de agent se pierde în tăcere — exact ce s-a întâmplat cu
              `furnizori-termene-convenite` și `furnizori-vechime`. */}
          {altele.length > 0 && (
            <section className="mt-7">
              <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                Restul casetelor trimise
              </h2>
              <ul className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {altele.map((x) => (
                  <CasetaMica key={x.c.id} c={x.c} peGrup={false}
                    invechit={etichetaCasetei(x.raport)} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
