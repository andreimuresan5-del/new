// Meniul zilei.
//
// Aceeași formă ca la Vânzări: perioada alege sursa, locația filtrează tot.
// „Săptămâna" vine din ultimul raport de meniul zilei scris de agent; „Luna"
// se calculează din cifrele zilnice, pe zilele lucrătoare.

import { useSearchParams } from 'react-router-dom'
import { CasetaMica, CifraMarePe, Comutator, Lipsa } from '../cfo/bucati'
import { DeDecis } from '../cfo/Casete'
import { casetaProaspata, perioadaCasetei, sursaRaportului } from '../cfo/caseteProaspete'
import { GraficMz } from './GraficMz'
import {
  LOCATII_ALEGERE, PERIOADE_MZ, douaSaptamani, numeLocatie,
  useMeniulZilei, type AlegereLocatie, type PerioadaMz,
} from './api'

// Cele patru casete, în grila 2×2, fiecare cu titlul ei de secțiune.
const GRILA: { titlu: string; id: string }[] = [
  { titlu: 'Bani', id: 'mz-profit' },
  { titlu: 'Zile', id: 'mz-zile' },
  { titlu: 'Feluri', id: 'mz-feluri' },
  { titlu: 'Din partea casei', id: 'mz-din-partea-casei' },
]

export function MeniulZileiPage() {
  const [params, setParams] = useSearchParams()
  const perioada = (PERIOADE_MZ.find((p) => p.cheie === params.get('p'))?.cheie ?? 'saptamana') as PerioadaMz
  const locParam = params.get('l')
  const locatie: AlegereLocatie = locParam === '1' ? 1 : locParam === '2' ? 2 : 'grup'

  function pune(cheie: 'p' | 'l', v: string) {
    const noi = new URLSearchParams(params)
    noi.set(cheie, v)
    setParams(noi, { replace: true })
  }

  const { candidate, raport, cifra, intrebari, metrici, seIncarca } = useMeniulZilei(perioada, locatie)
  const nume = numeLocatie(locatie)
  const zile = douaSaptamani(metrici, locatie)

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">Meniul zilei</h1>

      <div className="mt-3 flex flex-wrap gap-2">
        <Comutator eticheta="Perioada" optiuni={PERIOADE_MZ} ales={perioada} alege={(v) => pune('p', v)} />
        <Comutator eticheta="Locația" optiuni={LOCATII_ALEGERE} ales={locatie}
          alege={(v) => pune('l', String(v))} />
      </div>

      {seIncarca && <div className="mt-5 h-40 rounded-[14px] border border-[var(--linie)] bg-[var(--card)]" />}

      {!seIncarca && (
        <>
          <div className="mt-5">
            {cifra ? <CifraMarePe c={cifra} /> : (
              <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-5 py-6">
                <p className="text-sm text-[var(--text-2)]">
                  Nu există încă un raport de meniul zilei în formatul nou.
                  {' '}Rapoartele vechi se văd întregi în Rapoarte.
                </p>
              </div>
            )}
          </div>

          <div className="mt-4">
            <GraficMz zile={zile} numeLocatie={nume} />
          </div>

          {/* Nota apare DOAR când lipsește raportul lunii. Cât timp el
              există, casetele de jos se umplu din el, iar textul ar minți. */}
          {perioada === 'luna' && !raport && (
            <p className="mt-6 text-sm text-[var(--text-2)]">
              Luna se calculează din cifrele zilnice. Agentul n-a trimis încă raportul lunii în
              curs, deci casetele de mai jos sunt goale — alege „Săptămâna" ca să vezi cifrele
              scrise până acum.
            </p>
          )}
          {perioada === 'luna' && raport && (
            <p className="mt-6 text-sm text-[var(--text-2)]">
              Cifra mare se calculează din cifrele zilnice; casetele de mai jos vin{' '}
              {sursaRaportului(raport)}.
            </p>
          )}

          <div className="mt-6 grid gap-x-3 gap-y-6 sm:grid-cols-2">
            {GRILA.map(({ titlu, id }) => {
              // Din cel mai recent raport de meniul zilei care chiar are
              // caseta, nu dintr-unul ales o dată pentru tot tabul.
              const gasit = casetaProaspata(candidate, id, locatie)
              return (
                <section key={id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                      {titlu}
                    </h2>
                    {gasit && (
                      <span className="text-xs text-[var(--text-3)]">
                        {perioadaCasetei(gasit.raport)}
                      </span>
                    )}
                  </div>
                  <ul className="mt-2.5">
                    {gasit
                      ? <CasetaMica c={gasit.c} peGrup={gasit.peGrup} />
                      : <Lipsa text="fără date încă" />}
                  </ul>
                </section>
              )
            })}
          </div>

          {perioada === 'saptamana' && raport && intrebari.length > 0 && (
            <DeDecis reportId={raport.id} intrebari={intrebari} deschideCaseta={() => {}} />
          )}
        </>
      )}
    </div>
  )
}
