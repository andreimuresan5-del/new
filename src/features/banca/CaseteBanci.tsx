// Ce a scris agentul despre bani, plus mișcările din bancă.
//
// Stă deasupra listei de conturi: lista spune cât e acum, casetele spun ce
// înseamnă, iar graficul spune de unde vine.

import { Casete } from '../cfo/Casete'
import { perioada } from '../cfo/ui'
import { Istoric } from '../metrici/Istoric'
import { azi, cuZile, useMetrici } from '../metrici/api'
import { ISTORIC, METRICI_FOLOSITE } from '../taburi/config'
import { useCaseteDupaTab } from '../taburi/api'
import { useFluxZilnic } from '../dashboard/api'
import { FluxBani } from '../dashboard/FluxBani'

export function CaseteBanci() {
  const { peTab } = useCaseteDupaTab()
  const metrici = useMetrici(METRICI_FOLOSITE)
  const flux = useFluxZilnic(30)

  const alese = peTab.get('banci') ?? []
  const casete = alese.map((x) => x.caseta)
  const ultimul = alese.map((x) => x.raport).sort((a, b) => (a.period_end < b.period_end ? 1 : -1))[0]
  const grafice = casete
    .map((c) => ({ c, ist: ISTORIC[c.id] }))
    .filter((x): x is { c: typeof x.c; ist: NonNullable<typeof x.ist> } => !!x.ist)

  return (
    <>
      {casete.length > 0 && (
        <section className="mb-7">
          <Casete casete={casete} deschisId={null} comuta={() => {}} />
          {ultimul && (
            <p className="mt-3 text-xs text-[var(--text-3)]">
              Din raportul de {perioada(ultimul.period_start, ultimul.period_end)}
            </p>
          )}
        </section>
      )}

      {flux.data && flux.data.some((z) => z.intrari || z.iesiri) && (
        <section className="mb-7"><FluxBani zile={flux.data} /></section>
      )}

      {grafice.length > 0 && (
        <section className="mb-7 grid gap-3 lg:grid-cols-2">
          {grafice.map(({ c, ist }) => (
            <Istoric
              key={c.id}
              randuri={metrici.data ?? []}
              metric={ist.metric}
              locatie={ist.locatie}
              nume={ist.nume}
              de_la={cuZile(azi(), -90)}
              pana_la={azi()}
              unit={c.unit === 'pct' ? 'pct' : 'RON'}
              baza={ist.baza}
            />
          ))}
        </section>
      )}
    </>
  )
}
