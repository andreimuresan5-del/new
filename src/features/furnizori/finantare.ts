// Golul de finanțare pe săptămâni, din metrici.
//
// Stă separat de `api.ts` dinadins: aici nu se importă nici React, nici
// clientul Supabase, deci funcția se poate proba direct
// (scripts/verifica_casete.ts). Hook-ul din `api.ts` doar îi dă datele.

import type { Metrica } from '../metrici/api'

// O săptămână din graficul de finanțare. Un punct pe duminică.
export interface SaptamanaFinantare {
  zi: string
  /** Datorii la furnizorii de marfă minus stoc. Poate fi și negativ. */
  gol: number
  payables_goods: number | null
  stock_coverage_pct: number | null
  stock_days_total: number | null
  supplier_days: number | null
  cash_cycle_days: number | null
  payables_sales_days: number | null
}

const INSOTITORI = [
  'payables_goods', 'stock_coverage_pct', 'stock_days_total',
  'supplier_days', 'cash_cycle_days', 'payables_sales_days',
] as const

// Zilele le dă `supplier_financing_gap`: el e linia desenată, restul sunt
// context. O săptămână în care el lipsește n-are ce căuta pe grafic, chiar
// dacă vecinii lui există.
export function saptamaniFinantare(randuri: Metrica[]): SaptamanaFinantare[] {
  const alGrupului = randuri.filter((m) => m.location_id == null)
  const zile = [...new Set(
    alGrupului.filter((m) => m.metric === 'supplier_financing_gap').map((m) => m.day),
  )].sort()
  return zile.map((zi) => {
    const la = (metric: string) =>
      alGrupului.find((m) => m.metric === metric && m.day === zi)?.value ?? null
    const s = {
      zi,
      gol: la('supplier_financing_gap') as number,
    } as SaptamanaFinantare
    for (const k of INSOTITORI) s[k] = la(k)
    return s
  })
}
