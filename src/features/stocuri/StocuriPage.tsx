// Tabul Stocuri.
//
// Un singur comutator — locația — fiindcă stocul e o fotografie, nu o perioadă:
// se măsoară la o zi anume, nu se adună peste zile. Perioada ar fi fost un
// comutator care nu schimbă nimic.

import { useSearchParams } from 'react-router-dom'
import { CasetaMica, CifraMarePe, Comutator, Lipsa } from '../cfo/bucati'
import { casetaProaspata, perioadaCasetei } from '../cfo/caseteProaspete'
import { CASETE_STOCURI } from '../cfo/catalog'
import { etichetaCasetei } from '../cfo/invechire'
import { GestiuniBare } from './GestiuniBare'
import { GraficStoc } from './GraficStoc'
import {
  LOCATII_ALEGERE, numeLocatie, useStocuri, type AlegereLocatie,
} from './api'

export function StocuriPage() {
  const [params, setParams] = useSearchParams()
  const locParam = params.get('l')
  const locatie: AlegereLocatie = locParam === '1' ? 1 : locParam === '2' ? 2 : 'grup'

  function pune(v: AlegereLocatie) {
    const noi = new URLSearchParams(params)
    noi.set('l', String(v))
    setParams(noi, { replace: true })
  }

  const { toate, cifra, bare, saptamani, altele, seIncarca } = useStocuri(locatie)
  const nume = numeLocatie(locatie)

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">Stocuri</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">Cât stă în gestiuni, și cât stă degeaba.</p>

      <div className="mt-3 flex flex-wrap gap-2">
        <Comutator eticheta="Locația" optiuni={LOCATII_ALEGERE} ales={locatie} alege={pune} />
      </div>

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
                sursa: cifra ? `din raportul de ${perioadaCasetei(cifra.raport)}` : 'din raportul agentului',
                invechit: etichetaCasetei(cifra.raport),
              }} />
            ) : (
              <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-5 py-6">
                <p className="text-sm text-[var(--text-2)]">
                  Agentul n-a scris încă o casetă de stocuri pe gestiuni.
                </p>
              </div>
            )}
          </div>

          <div className="mt-4">
            <GestiuniBare bare={bare} />
          </div>

          <div className="mt-6 grid gap-x-3 gap-y-6 sm:grid-cols-2">
            {CASETE_STOCURI.map(({ titlu, id }) => {
              // Fiecare casetă din raportul ei: zilnicul și săptămânalul stau
              // unul lângă altul, deci perioada se scrie sub fiecare.
              const gasit = casetaProaspata(toate, id, locatie)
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
                      ? <CasetaMica c={gasit.c} peGrup={gasit.peGrup}
                          invechit={etichetaCasetei(gasit.raport)} />
                      : <Lipsa text="fără date încă" />}
                  </ul>
                </section>
              )
            })}
          </div>

          <section className="mt-7">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
              Istoric
            </h2>
            <div className="mt-2.5">
              <GraficStoc saptamani={saptamani} numeLocatie={nume} />
            </div>
          </section>

          {/* Orice casetă de stocuri pe care pagina n-o așază anume. Fără
              secțiunea asta, o casetă trimisă de agent se pierde în tăcere:
              `stocuri-saptamana-astur` venea în fiecare raport săptămânal și nu
              se vedea nicăieri. Fiecare își poartă perioada, fiindcă aici
              ajung casete din rapoarte de ritmuri diferite. */}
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
