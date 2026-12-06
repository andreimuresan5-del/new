// Stocurile: zilele de stoc pe gestiuni, și cât stă peste țintă.
//
// Zilele de stoc vin din `cfo_metrics`, nu din tabelul scris în `details_md`.
// Un tabel markdown parsat greșit dă un număr plauzibil și fals; metricii au
// locație, zi și unitate, și se pot citi fără ghicit.

import { useMemo } from 'react'
import type { Caseta, Report } from '../cfo/api'
import { useReports } from '../cfo/api'
import { useMetrici, ultima, type Metrica } from '../metrici/api'

export type AlegereLocatie = 'grup' | 1 | 2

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
export const GESTIUNI: { metric: string; nume: string; tinta: number }[] = [
  { metric: 'stock_days_kitchen', nume: 'Bucătărie', tinta: 7 },
  { metric: 'stock_days_bar', nume: 'Bar', tinta: 15 },
  { metric: 'stock_days_tobacco', nume: 'Tutun', tinta: 14 },
]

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
  // Peste țintă până la dublu e galben, peste dublu e roșu. Pragurile astea
  // dau exact semaforul pe care-l scrie agentul în tabelul lui: bar DR 25 din
  // 15 e galben, bar Astur 38 din 15 e roșu.
  stare: 'green' | 'yellow' | 'red'
  zi: string
}

function stareaFata(zile: number, tinta: number): BaraGestiune['stare'] {
  if (zile <= tinta) return 'green'
  return zile <= tinta * 2 ? 'yellow' : 'red'
}

// Zilele de stoc n-au rând pe grup, și nici n-ar avea sens: zilele a două
// locații nu se adună și nu se mediază — ar trebui stocul total împărțit la
// consumul total, pe care nu-l avem. Pe grup arătăm ambele locații, separat.
export function gestiuni(randuri: Metrica[], locatie: AlegereLocatie): BaraGestiune[] {
  const locatii: number[] = locatie === 'grup' ? [1, 2] : [locatie]
  const iesite: BaraGestiune[] = []
  for (const g of GESTIUNI) {
    for (const l of locatii) {
      const u = ultima(randuri, g.metric, l)
      if (!u) continue
      iesite.push({
        cheie: `${g.metric}-${l}`,
        nume: locatie === 'grup' ? `${g.nume} ${l === 1 ? 'Astur' : 'DR'}` : g.nume,
        locatie: l,
        zile: u.valoare,
        tinta: g.tinta,
        stare: stareaFata(u.valoare, g.tinta),
        zi: u.zi,
      })
    }
  }
  return iesite
}

// ---------- casetele raportului ----------

export function ultimulRaportCuStocuri(rapoarte: Report[]): Report | null {
  return rapoarte.find((r) => (r.cards ?? []).some((c) => c.id.startsWith('stocuri-gestiuni')))
    ?? rapoarte.find((r) => (r.cards ?? []).some((c) => c.id === 'food-cost' || c.id.startsWith('intrari-vs-vanzari')))
    ?? null
}

export function casetaLocatiei(
  raport: Report | null, id: string, locatie: AlegereLocatie,
): { c: Caseta; peGrup: boolean } | null {
  if (!raport) return null
  const toate = raport.cards ?? []
  if (locatie === 'grup') {
    const g = toate.find((c) => c.id === id && c.location_id == null) ?? toate.find((c) => c.id === id)
    return g ? { c: g, peGrup: false } : null
  }
  const sufix = locatie === 1 ? 'astur' : 'dr'
  const aLocatiei = toate.find((c) => c.id === id && c.location_id === locatie)
    ?? toate.find((c) => c.id === `${id}-${sufix}`)
  if (aLocatiei) return { c: aLocatiei, peGrup: false }
  const g = toate.find((c) => c.id === id)
  return g ? { c: g, peGrup: true } : null
}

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

  return useMemo(() => {
    const raport = ultimulRaportCuStocuri(rapoarte.data ?? [])
    const cifra = casetaLocatiei(raport, 'stocuri-gestiuni', locatie)
    return {
      raport,
      cifra,
      bare: gestiuni(metrici.data ?? [], locatie),
      saptamani: saptamaniStoc(metrici.data ?? [], locatie),
      seIncarca: rapoarte.isLoading || metrici.isLoading,
    }
  }, [rapoarte.data, rapoarte.isLoading, metrici.data, metrici.isLoading, locatie])
}
