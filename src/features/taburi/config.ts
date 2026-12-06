// Taburile aplicației, și cum ajunge o casetă a agentului în tabul ei.

import type { Caseta, TabCaseta } from '../cfo/api'

export interface Tab {
  cheie: TabCaseta | 'acasa' | 'rapoarte' | 'decizii'
  nume: string
  to: string
  icoana: string
  // apare în bara de jos pe telefon
  jos?: boolean
}

export const TABURI: Tab[] = [
  { cheie: 'acasa', nume: 'Acasă', to: '/', icoana: 'acasa', jos: true },
  { cheie: 'vanzari', nume: 'Vânzări', to: '/vanzari', icoana: 'vanzari', jos: true },
  { cheie: 'stocuri', nume: 'Stocuri', to: '/stocuri', icoana: 'stocuri' },
  { cheie: 'banci', nume: 'Bănci & cash', to: '/banca', icoana: 'banca', jos: true },
  { cheie: 'furnizori', nume: 'Furnizori', to: '/furnizori', icoana: 'furnizori' },
  { cheie: 'rapoarte', nume: 'Rapoarte', to: '/rapoarte', icoana: 'rapoarte' },
  { cheie: 'decizii', nume: 'Decizii', to: '/decizii', icoana: 'decizii', jos: true },
]

// Unde se duce o casetă când agentul nu trimite `tab`.
//
// Deducerea din `id` e o plasă de siguranță, nu regula. Agentul știe mai bine
// despre ce a scris decât un șablon de nume, de aceea `tab` bate lista asta.
const DUPA_ID: { sablon: RegExp; tab: TabCaseta }[] = [
  { sablon: /^mz[-_]/i, tab: 'meniul-zilei' },
  { sablon: /^(vz[-_]|grup|astur|dr|drunken|vanzari|delivery)/i, tab: 'vanzari' },
  { sablon: /^(stocuri|intrari|food[-_]?cost|inventar|gestiuni)/i, tab: 'stocuri' },
  { sablon: /^(ing|bt|brd|procredit|banca|banci|cash|casa|avansuri|lichidit)/i, tab: 'banci' },
  { sablon: /^(furnizori|restante|plati|payables)/i, tab: 'furnizori' },
]

export function tabulCasetei(c: Caseta): TabCaseta {
  if (c.tab) return c.tab
  for (const { sablon, tab } of DUPA_ID) if (sablon.test(c.id)) return tab
  // Nepotrivită nicăieri: rămâne doar în raport. Mai bine lipsește dintr-un tab
  // decât să apară în cel greșit, unde ar fi citită în alt context.
  return 'raport'
}

// Ce serie din `cfo_metrics` stă în spatele unei casete, pentru graficul de
// istoric. Ce nu e aici se afișează fără grafic — un grafic greșit sub o cifră
// corectă e mai rău decât niciun grafic.
export const ISTORIC: Record<string, { metric: string; locatie: number | null | 'grup'; nume: string; baza?: 'zero' | 'minim' }> = {
  grup: { metric: 'revenue_net', locatie: 'grup', nume: 'Vânzări nete pe zi · grup' },
  astur: { metric: 'revenue_net', locatie: 1, nume: 'Vânzări nete pe zi · Astur' },
  dr: { metric: 'revenue_net', locatie: 2, nume: 'Vânzări nete pe zi · Drunken Rat' },
  ing: { metric: 'cash_balance', locatie: 'grup', nume: 'Bani în conturi', baza: 'minim' },
  'casa-avansuri': { metric: 'cash_on_hand', locatie: 'grup', nume: 'Numerar în casă' },
  furnizori: { metric: 'overdue_payables', locatie: 'grup', nume: 'Furnizori restanți' },
  'furnizori-restanti': { metric: 'overdue_payables', locatie: 'grup', nume: 'Furnizori restanți' },
  'food-cost': { metric: 'food_cost_real', locatie: 'grup', nume: 'Food cost real' },
  'delivery-astur': { metric: 'delivery_share', locatie: 1, nume: 'Pondere livrări · Astur' },
  'delivery-dr': { metric: 'delivery_share', locatie: 2, nume: 'Pondere livrări · Drunken Rat' },
}

// Toate seriile de care are nevoie aplicația. O singură cerere, nu una pe casetă.
export const METRICI_FOLOSITE = [
  'revenue_net', 'cash_balance', 'cash_on_hand', 'advances_balance',
  'overdue_payables', 'food_cost_real', 'runway_days', 'orders', 'avg_check',
  'delivery_share', 'house_comps', 'purchases_to_sales',
  'revenue_week', 'orders_week',
  // indicatorii de pe Acasă
  'cash_runway_weeks', 'cash_runway_days',
  'ebitda_mtd', 'ebitda_mtd_pct',
  'prime_cost_pct', 'prime_cost_basis',
  'revenue_yoy_pct', 'guests_yoy_pct', 'revenue_4w_trend_pct',
  'overdue_30plus', 'debt_due_30d',
  'revenue_per_labour_hour',
  // fondurile proprii și linia, raportate de agent
  'own_funds', 'credit_line_drawn', 'cash_runway_line_weeks',
]

// Numele indicatorilor, pentru pagina de istoric.
export const NUME_INDICATOR: Record<string, { nume: string; unit: 'RON' | 'pct' | 'weeks' }> = {
  cash_runway_weeks: { nume: 'Cash runway', unit: 'weeks' },
  cash_runway_days: { nume: 'Cash runway (zile)', unit: 'RON' },
  ebitda_mtd: { nume: 'EBITDA de la început de lună', unit: 'RON' },
  ebitda_mtd_pct: { nume: 'EBITDA, % din vânzări', unit: 'pct' },
  prime_cost_pct: { nume: 'Prime cost', unit: 'pct' },
  revenue_yoy_pct: { nume: 'Vânzări față de anul trecut', unit: 'pct' },
  guests_yoy_pct: { nume: 'Clienți față de anul trecut', unit: 'pct' },
  revenue_4w_trend_pct: { nume: 'Trend vânzări, 4 săptămâni', unit: 'pct' },
  overdue_30plus: { nume: 'Restanțe peste 30 de zile', unit: 'RON' },
  debt_due_30d: { nume: 'Scadente în 30 de zile', unit: 'RON' },
  revenue_per_labour_hour: { nume: 'Vânzări pe oră lucrată', unit: 'RON' },
  own_funds: { nume: 'Fonduri proprii', unit: 'RON' },
  credit_line_drawn: { nume: 'Tras din linia de credit', unit: 'RON' },
  cash_runway_line_weeks: { nume: 'Cash runway cu linia de credit', unit: 'weeks' },
  revenue_net: { nume: 'Vânzări nete', unit: 'RON' },
  food_cost_real: { nume: 'Food cost real', unit: 'pct' },
  cash_balance: { nume: 'Bani în conturi', unit: 'RON' },
  overdue_payables: { nume: 'Furnizori restanți', unit: 'RON' },
}
