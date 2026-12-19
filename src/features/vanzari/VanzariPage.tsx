// Tabul Vânzări.
//
// Două comutatoare sus — perioadă și locație — care filtrează tot ecranul.
// Perioada alege SURSA, nu doar ce se afișează: „Ieri" vine din raportul
// zilnic, „Săptămâna" din cel săptămânal, „Luna" din vânzările zilnice.
// O casetă scrisă într-un raport nu apare niciodată sub altă perioadă: un
// „−8,9% vs sâmbăta trecută" citit sub titlul „Luna" e o cifră greșită pe care
// n-o prinde nimeni.

import { Link, useSearchParams } from 'react-router-dom'
import { CasetaMica, CifraMarePe, Comutator, Lipsa } from '../cfo/bucati'
import { SECTIUNI_VANZARI } from '../cfo/catalog'
import { etichetaCasetei } from '../cfo/invechire'
import type { Caseta as CasetaT } from '../cfo/api'
import { casetaProaspata, perioadaCasetei, sursaRaportului } from '../cfo/caseteProaspete'
import { azi } from '../metrici/api'
import { GraficVanzari } from './GraficVanzari'
import {
  LOCATII_ALEGERE, PERIOADE, numeLocatie, serieOptSaptamani,
  tintaZilnica, useVanzari, type AlegereLocatie, type Perioada,
} from './api'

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

  const { candidate, raport, zilnic, cifra, metrici, tinte, altele, seIncarca } = useVanzari(perioada, locatie)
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
                      {' '}Ultimul raport e cel zilnic, de {perioadaCasetei(zilnic)} —{' '}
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

          {/* Nota apare DOAR când lipsește raportul lunii. Cât timp el
              există, casetele de jos se umplu din el, iar textul ar minți. */}
          {perioada === 'luna' && !raport && (
            <p className="mt-6 text-sm text-[var(--text-2)]">
              Luna se calculează din vânzările zilnice. Agentul n-a trimis încă raportul lunii
              în curs, deci casetele de mai jos sunt goale — alege „Ieri" sau „Săptămâna" ca să
              vezi cifrele scrise până acum.
            </p>
          )}

          {SECTIUNI_VANZARI.map((s) => {
            const randuri = s.casete.map(({ id, seAduna }) => {
              // Numai din felul perioadei alese — un zilnic n-are voie să
              // apară sub „Săptămâna" — dar din cel mai recent raport de felul
              // acela care chiar o conține, nu dintr-unul ales o dată pe tab.
              const gasit = casetaProaspata(candidate, id, locatie)
              // Caseta poate veni dintr-un raport mai vechi decât cel al
              // secțiunii: titlul scrie „din raportul de ieri", dar casetele
              // de dedesubt se caută fiecare pe cont propriu. Eticheta e pe
              // casetă, nu pe secțiune, ca să arate CARE anume a rămas în urmă.
              const invechit = gasit ? etichetaCasetei(gasit.raport) : null
              if (gasit && !(gasit.peGrup && locatie !== 'grup')) {
                return <CasetaMica key={id} c={gasit.c} peGrup={false} invechit={invechit} />
              }
              if (seAduna && locatie === 'grup') {
                const adunat = adunatPeGrup(id)
                if (adunat) {
                  return (
                    <CasetaMica key={id} c={adunat} peGrup={false}
                      invechit={raport ? etichetaCasetei(raport) : null} />
                  )
                }
              }
              if (gasit) {
                return <CasetaMica key={id} c={gasit.c} peGrup={gasit.peGrup} invechit={invechit} />
              }
              return <Lipsa key={id} text="fără date încă" />
            })
            if (s.problemeLivrare) {
              for (const c of problemeLivrare) {
                randuri.push(
                  <CasetaMica key={c.id} c={c} peGrup={false}
                    invechit={raport ? etichetaCasetei(raport) : null} />,
                )
              }
            }
            return (
              <section key={s.titlu} className="mt-7">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                    {s.titlu}
                  </h2>
                  {raport && (
                    <span className="text-xs text-[var(--text-3)]">{sursaRaportului(raport)}</span>
                  )}
                </div>
                <ul className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{randuri}</ul>
              </section>
            )
          })}

          {/* Orice casetă de vânzări pe care pagina n-o așază anume. Fără
              secțiunea asta, casetele de previziune trimise într-un raport pe
              toată luna nu se vedeau nicăieri. Nu ține de comutatorul de
              perioadă — de-asta fiecare își scrie perioada ei. */}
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
