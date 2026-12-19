// Stocurile: zilele de stoc pe gestiuni, și cât stă peste țintă.
//
// Zilele de stoc vin din `cfo_metrics`, nu din tabelul scris în `details_md`.
// Un tabel markdown parsat greșit dă un număr plauzibil și fals; metricii au
// locație, zi și unitate, și se pot citi fără ghicit.

import { useMemo } from 'react'
import { useReports } from '../cfo/api'
import { casetaProaspata, caseteNecunoscute } from '../cfo/caseteProaspete'
import { CASETE_STOCURI, CIFRA_STOCURI, cuSufixe } from '../cfo/catalog'
import { tintaCurenta, useMetrici, useTinte, ultima, type Metrica, type Tinta } from '../metrici/api'

export type { AlegereLocatie } from '../cfo/caseteProaspete'
import type { AlegereLocatie } from '../cfo/caseteProaspete'

export const LOCATII_ALEGERE: { cheie: AlegereLocatie; nume: string }[] = [
  { cheie: 'grup', nume: 'Grup' },
  { cheie: 1, nume: 'Astur' },
  { cheie: 2, nume: 'DR' },
]

export function numeLocatie(l: AlegereLocatie): string {
  return l === 'grup' ? 'grup' : l === 1 ? 'Astur' : 'Drunken Rat'
}

// Gestiunile cu țintă. Consumabilele n-au: ieșirile lor au început să fie
// trecute pe consum abia de curând, deci „zilele de stoc" la ele n-ar măsura
// nimic. O bară fără țintă, lângă unele cu țintă, s-ar citi tot ca o abatere.
//
// `tinta` e linia desenată peste bară; `warn` și `crit` sunt pragurile
// culorii. La bar nu coincid: linia stă la 15 zile, dar galbenul începe abia
// la 21 — ținta e unde vrem să ajungem, pragul e unde devine o problemă.
//
// Valorile de aici sunt doar implicitele. Adevărul stă în Ținte
// (`cfo_targets`, metricii `stock_days_*`, cu `value`, `warn_value`,
// `crit_value`), de unde citește și agentul — un singur loc, nu două care se
// depărtează una de alta fără să observe nimeni.
export interface Praguri { tinta: number; warn: number; crit: number }

export const GESTIUNI: { metric: string; nume: string; implicit: Praguri }[] = [
  { metric: 'stock_days_kitchen', nume: 'Bucătărie', implicit: { tinta: 7, warn: 7, crit: 10 } },
  { metric: 'stock_days_bar', nume: 'Bar', implicit: { tinta: 15, warn: 21, crit: 30 } },
  { metric: 'stock_days_tobacco', nume: 'Tutun', implicit: { tinta: 14, warn: 14, crit: 30 } },
]

// Fiecare câmp se ia separat: o țintă scrisă pe jumătate (valoare fără praguri)
// nu trebuie să lase barele fără culoare.
export function praguri(
  tinte: Tinta[], metric: string, locatie: number, implicit: Praguri,
): Praguri {
  const aLocatiei = tintaCurenta(tinte, metric, locatie)
  const peGrup = tintaCurenta(tinte, metric, null)
  const ia = (camp: 'value' | 'warn_value' | 'crit_value') =>
    aLocatiei?.[camp] ?? peGrup?.[camp] ?? null
  return {
    tinta: ia('value') ?? implicit.tinta,
    warn: ia('warn_value') ?? implicit.warn,
    crit: ia('crit_value') ?? implicit.crit,
  }
}

export const METRICI_STOC = [
  ...GESTIUNI.map((g) => g.metric),
  'stock_value', 'stock_over_target', 'food_cost_real',
]

export interface BaraGestiune {
  cheie: string
  nume: string
  locatie: number | null
  zile: number
  tinta: number
  warn: number
  crit: number
  stare: 'green' | 'yellow' | 'red'
  zi: string
}

function stareaFata(zile: number, p: Praguri): BaraGestiune['stare'] {
  if (zile <= p.warn) return 'green'
  return zile <= p.crit ? 'yellow' : 'red'
}

// Zilele de stoc n-au rând pe grup, și nici n-ar avea sens: zilele a două
// locații nu se adună și nu se mediază — ar trebui stocul total împărțit la
// consumul total, pe care nu-l avem. Pe grup arătăm ambele locații, separat.
export function gestiuni(
  randuri: Metrica[], tinte: Tinta[], locatie: AlegereLocatie,
): BaraGestiune[] {
  const locatii: number[] = locatie === 'grup' ? [1, 2] : [locatie]
  const iesite: BaraGestiune[] = []
  for (const g of GESTIUNI) {
    for (const l of locatii) {
      const u = ultima(randuri, g.metric, l)
      if (!u) continue
      const p = praguri(tinte, g.metric, l, g.implicit)
      iesite.push({
        cheie: `${g.metric}-${l}`,
        nume: locatie === 'grup' ? `${g.nume} ${l === 1 ? 'Astur' : 'DR'}` : g.nume,
        locatie: l,
        zile: u.valoare,
        tinta: p.tinta,
        warn: p.warn,
        crit: p.crit,
        stare: stareaFata(u.valoare, p),
        zi: u.zi,
      })
    }
  }
  return iesite
}

// ---------- casetele raportului ----------

// `ultimulRaportCuStocuri` și `casetaLocatiei` au dispărut pe 11 dec 2026.
// Alegeau UN raport pentru tot tabul, după `stocuri-gestiuni*`, care vine
// zilnic — iar „Intrări vs vânzări" și „Food cost", care vin doar săptămânal,
// se căutau în raportul zilnic, nu existau acolo și ieșeau goale. Acum
// fiecare casetă se ia din cel mai recent raport care o conține: vezi
// `casetaProaspata` din `../cfo/caseteProaspete`.

// ---------- graficul pe săptămâni ----------

export interface SaptamanaStoc {
  zi: string
  total: number
  pesteTinta: number | null
}

// `stock_value` și `stock_over_target` se scriu săptămânal, duminica. Luăm
// zilele în care există stocul total — fără el, „peste țintă" n-are din ce
// parte să fie.
export function saptamaniStoc(randuri: Metrica[], locatie: AlegereLocatie): SaptamanaStoc[] {
  const loc = locatie === 'grup' ? null : locatie
  const zile = [...new Set(
    randuri.filter((m) => m.metric === 'stock_value' && m.location_id === loc).map((m) => m.day),
  )].sort()
  return zile.map((zi) => {
    const total = randuri.find((m) => m.metric === 'stock_value' && m.day === zi && m.location_id === loc)!.value
    const peste = randuri.find((m) => m.metric === 'stock_over_target' && m.day === zi && m.location_id === loc)?.value
    return { zi, total, pesteTinta: peste ?? null }
  })
}

// ---------- totul la un loc ----------

export function useStocuri(locatie: AlegereLocatie) {
  const rapoarte = useReports()
  const metrici = useMetrici(METRICI_STOC)
  const tinte = useTinte()

  return useMemo(() => {
    const toate = rapoarte.data ?? []
    const cifra = casetaProaspata(toate, CIFRA_STOCURI, locatie)
    // Tot ce mai trimite agentul pe tabul ăsta și pagina n-așază anume. Până pe
    // 19 dec 2026 nu exista coada asta, iar `stocuri-saptamana-astur` — trimisă
    // în fiecare raport săptămânal — nu se vedea nicăieri.
    const asezate = cuSufixe([CIFRA_STOCURI, ...CASETE_STOCURI.map((c) => c.id)])
    return {
      toate,
      cifra,
      altele: caseteNecunoscute(toate, 'stocuri', asezate),
      bare: gestiuni(metrici.data ?? [], tinte.data ?? [], locatie),
      saptamani: saptamaniStoc(metrici.data ?? [], locatie),
      seIncarca: rapoarte.isLoading || metrici.isLoading || tinte.isLoading,
    }
  }, [rapoarte.data, rapoarte.isLoading, metrici.data, metrici.isLoading,
      tinte.data, tinte.isLoading, locatie])
}
