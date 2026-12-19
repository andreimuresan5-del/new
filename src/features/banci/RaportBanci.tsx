// Ce a scris agentul despre bănci, deasupra tabloului de conturi.
//
// Tabelul de conturi e primul lucru: întrebarea „câți bani avem" se pune
// înaintea oricărei alteia, iar răspunsul nu e soldul primit de la bancă.

import { Link } from 'react-router-dom'
import { Markdown } from '../cfo/Markdown'
import { CasetaMica, Lipsa } from '../cfo/bucati'
import { etichetaCasetei } from '../cfo/invechire'
import { perioadaCasetei } from '../cfo/caseteProaspete'
import { GraficLinie } from './GraficLinie'
import { GraficFlux } from './GraficFlux'
import { useRaportBanci, type CasetaCuRaport } from './raportApi'
import { useFonduriProprii, useSumaTrasaING } from './api'
import { SumaTrasaText } from './SumaTrasa'
import { useAccounts } from '../banca/api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

function lei(v: number): string {
  return `${nr0.format(Math.round(v))} lei`
}

function Sursa({ x }: { x: CasetaCuRaport }) {
  const invechit = etichetaCasetei(x.raport)
  return (
    <>
      {invechit && (
        <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--atentie-text)' }}>
          {invechit}
        </p>
      )}
      <p className="mt-2 text-xs text-[var(--text-3)]">
        din raportul de {perioadaCasetei(x.raport)}
      </p>
    </>
  )
}

export function RaportBanci() {
  const d = useRaportBanci()
  const proprii = useFonduriProprii()
  const conturi = useAccounts()
  const linia = d.linia

  // Cifra mare vine din CONTURI, nu din caseta agentului. Caseta e un text
  // înghețat la data raportului; banca se sincronizează în fiecare noapte.
  // Pe 08.12 caseta spunea încă −452 lei, din 06.12, în timp ce soldul real
  // urcase cu 18k — adică pagina arăta bani proprii negativi când nu mai erau.
  const sincronizat = (conturi.data ?? [])
    .map((a) => a.updated_at)
    .filter(Boolean)
    .sort()
    .pop()
  const sumaTrasa = useSumaTrasaING()
  const limita = linia?.limit_amount ?? null
  // Suma trasă nu mai e cifra scrisă de om: vine din metricul agentului, ori
  // se deduce din soldul primit de la ING. Vezi useSumaTrasaING.
  const trasa = sumaTrasa.valoare
  const folosit = limita && trasa != null ? (trasa / limita) * 100 : null

  if (d.seIncarca) {
    return <div className="mt-5 h-40 rounded-[14px] border border-[var(--linie)] bg-[var(--card)]" />
  }

  return (
    <>
      {/* 1. Conturile și banii proprii */}
      <section className="mt-6">
        {/* Legătura spre pagina conturilor stă aici, lângă tabelul lor. Raportul
            agentului a împins tabloul de conturi la 2000px de capul paginii, iar
            butonul „Leagă o bancă" — singurul loc de unde se adaugă o bancă — a
            rămas la două ecrane și jumătate de derulare. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
            Conturi și bani proprii
          </h2>
          <Link to="/banca/conturi" className="text-sm font-medium text-[var(--text-2)] underline hover:text-[var(--text)]">
            Conturi bancare · leagă o bancă
          </Link>
        </div>
        <div className="mt-2.5 grid gap-3 lg:grid-cols-3">
          <div className="min-w-0 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4 lg:col-span-2">
            {d.fonduri ? (
              <>
                <Markdown text={d.fonduri.c.details_md ?? ''} />
                <p className="mt-3 border-t border-[var(--linie)] pt-3 text-sm text-[var(--text-2)]">
                  Tabelul e din raportul agentului, cu soldurile de atunci. De la bancă, acum:{' '}
                  {(conturi.data ?? []).filter((a) => a.current_balance != null).map((a, i) => (
                    <span key={a.id} className="cifre">
                      {i > 0 && ' · '}{a.name} {nr0.format(Math.round(a.current_balance!))}
                    </span>
                  ))}.
                </p>
                <Sursa x={d.fonduri} />
              </>
            ) : (
              <p className="text-sm text-[var(--text-2)]">
                Agentul n-a scris încă tabelul conturilor.
              </p>
            )}
          </div>

          <div className="self-start rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
            <p className="text-[13px] text-[var(--text-2)]">Bani proprii</p>
            <p className="cifre mt-1.5 text-[32px] font-bold leading-none tracking-tight">
              {proprii.seIncarca ? '—' : lei(proprii.valoare)}
            </p>
            {/* Minusul dintre soldul băncii și linia netrasă nu e o gaură în
                banii firmei: sunt plăți programate și autorizări de card pe
                care XPCD-ul le-a scăzut deja, dar care n-au plecat încă.
                Se arată, nu se scad. */}
            {!proprii.seIncarca && proprii.inAsteptare > 0 && (
              <p className="mt-1.5 text-xs text-[var(--text-3)]">
                În așteptare la ING: <span className="cifre">{lei(proprii.inAsteptare)}</span> —
                plăți programate și autorizări de card nedecontate.
              </p>
            )}
            {sincronizat && (
              <p className="mt-1.5 text-xs text-[var(--text-3)]">
                din conturi, sincronizate {new Date(sincronizat).toLocaleString('ro-RO', {
                  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                })}
              </p>
            )}
            {d.fonduri && (
              <p className="mt-2 text-sm text-[var(--text-2)]">
                {d.fonduri.c.verdict}
                <span className="text-[var(--text-3)]">
                  {' '}— din raportul de {perioadaCasetei(d.fonduri.raport)}
                </span>
              </p>
            )}

            {limita != null && trasa == null && (
              <div className="mt-4">
                <p className="text-[13px] text-[var(--text-2)]">Linie folosită</p>
                <p className="cifre mt-1 text-[15px] text-[var(--text-3)]">
                  necunoscut · disponibil —
                </p>
                <p className="mt-1 text-xs text-[var(--text-3)]">
                  Agentul n-a trimis cifra zilei. Din soldul ING nu se poate deduce.
                </p>
              </div>
            )}
            {limita != null && trasa != null && folosit != null && (
              <div className="mt-4 border-t border-[var(--linie)] pt-3">
                <p className="text-[13px] text-[var(--text-2)]">Linie folosită</p>
                <p className="cifre mt-1 text-sm">
                  <span className="font-semibold">{nr0.format(Math.round(trasa))}</span>
                  <span className="text-[var(--text-2)]"> / {nr0.format(Math.round(limita))} lei</span>
                  <span className="ml-2 text-[var(--text-2)]">({nr0.format(Math.round(folosit))}%)</span>
                  <span className="ml-2 text-[var(--text-2)]">· disponibil {nr0.format(Math.round(limita - trasa))} lei</span>
                </p>
                {/* Banda e palidă, ca peste tot: cifra e cea care spune cât. */}
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.06]">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${Math.min(folosit, 100)}%`,
                      background: folosit > 70 ? 'rgba(200,55,45,.65)' : 'rgba(201,138,0,.65)',
                    }}
                  />
                </div>
                {/* De unde vine cifra schimbă cât te poți baza pe ea, deci se
                    spune de fiecare dată, nu doar când e veche. */}
                <p className={`mt-2 text-xs ${sumaTrasa.veche ? 'font-medium text-[var(--atentie-text)]' : 'text-[var(--text-3)]'}`}>
                  <SumaTrasaText t={sumaTrasa} />
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Linia de credit în timp */}
      <section className="mt-7">
        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
          Linia de credit
        </h2>
        <div className="mt-2.5">
          <GraficLinie zile={d.serie} limita={limita} />
        </div>
        {d.linie && (
          <ul className="mt-3">
            <CasetaMica c={d.linie.c} peGrup={false} invechit={etichetaCasetei(d.linie.raport)} />
          </ul>
        )}
      </section>

      {/* 3. Intrări și ieșiri */}
      <section className="mt-7">
        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
          Intrări și ieșiri
        </h2>
        <div className="mt-2.5">
          <GraficFlux saptamani={d.flux.saptamani} />
        </div>
        <p className="mt-2 text-xs text-[var(--text-3)]">
          Din tranzacțiile din tablou. Tragerile și rambursările liniei sunt scoase — banii din
          linie nu sunt o încasare, iar rambursarea nu e o cheltuială
          {d.flux.trase > 0 && `: trași ${nr0.format(Math.round(d.flux.trase))}, rambursați ${nr0.format(Math.round(d.flux.rambursate))} lei în perioada asta`}.
          {d.flux.transferuriCuCapatNevazut > 0 && (
            <> Banii mutați din alte conturi ale firmei apar ca intrări
            ({d.flux.transferuriCuCapatNevazut} {d.flux.transferuriCuCapatNevazut === 1 ? 'transfer' : 'transferuri'}):
            conturile de unde vin nu sunt încă legate, deci încasările care i-au produs nu se
            văd nicăieri. Când se leagă, ies din grafic pe amândouă părțile.</>
          )}
          {' '}Defalcarea pe surse și pe destinații e în caseta de mai jos.
        </p>
        {d.casetaFlux && (
          <ul className="mt-3">
            <CasetaMica c={d.casetaFlux.c} peGrup={false} invechit={etichetaCasetei(d.casetaFlux.raport)} />
          </ul>
        )}
      </section>

      {/* 4. Restul */}
      <section className="mt-7">
        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
          Plăți
        </h2>
        <ul className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {([d.taxe, d.card, d.deClarificat] as const).map((x, i) => (
            x ? <CasetaMica key={x.c.id} c={x.c} peGrup={false}
                  invechit={etichetaCasetei(x.raport)} />
              : <Lipsa key={`gol-${i}`} text="fără date încă" />
          ))}
        </ul>
      </section>
    </>
  )
}
