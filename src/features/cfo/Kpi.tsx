// Cifrele-cheie dintr-un raport al agentului.
//
// Agentul le trimite ca obiecte:
//   { value, unit, location_id, vs_last_period_pct, light }
// Pagina le punea direct în text și ieșea „revenue_net_dr[object Object]".
//
// Se acceptă și forma simplă (doar un număr sau un text), ca un raport mai
// vechi sau scris altfel să nu dispară din pagină.

import { Bec } from './ui'
import type { Severity } from './api'

const LOCATII: Record<number, string> = { 1: 'Astur', 2: 'Drunken Rat' }

// Sufixele de locație din cheie, când agentul nu trimite location_id.
const SUFIXE: Record<string, string> = {
  dr: 'Drunken Rat',
  drunken: 'Drunken Rat',
  astur: 'Astur',
  grup: 'grup',
  total: 'grup',
}

// Numele în română ale indicatorilor. Ce nu e aici se afișează din cheie,
// curățată — mai bine o cheie lizibilă decât o etichetă inventată greșit.
const NUME: Record<string, string> = {
  revenue_net: 'Vânzări nete',
  revenue_gross: 'Vânzări cu TVA',
  food_cost_real: 'Food cost real',
  food_cost_theoretic: 'Food cost teoretic',
  food_cost_variance: 'Diferență food cost',
  labour_cost: 'Cost personal',
  labour_cost_pct: 'Cost personal',
  consumables: 'Consumabile',
  consumables_pct: 'Consumabile',
  cash_balance: 'Bani în conturi',
  cash_in: 'Încasări cash',
  cash_out: 'Plăți',
  // Trezoreria de casă, raportată zilnic de agent.
  cash_on_hand: 'Numerar în casă',
  advances_balance: 'Sold avansuri',
  advance_in: 'Note pe „Avans"',
  cash_out_receipts: 'Plăți cu chitanță',
  advance_out: 'Plăți neverificate',
  bank_deposits: 'Depuneri bancare',
  receivables: 'De încasat',
  payables: 'De plătit',
  overdue_payables: 'Facturi restante',
  covers: 'Clienți',
  avg_check: 'Bon mediu',
  orders: 'Comenzi',
  delivery_share: 'Pondere livrări',
  delivery_profit: 'Profit livrări',
  house_comps: 'Din partea casei',
  staff_meals: 'Masa personalului',
  stock_variance: 'Lipsă la inventar',
  runway_days: 'Zile de acoperire',
  margin: 'Marjă',
  profit: 'Profit',
}

function desparte(cheie: string): { nume: string; locatie: string | null } {
  const parti = cheie.split('_')
  const ultim = parti[parti.length - 1]?.toLowerCase()
  if (parti.length > 1 && SUFIXE[ultim]) {
    const stem = parti.slice(0, -1).join('_')
    return { nume: NUME[stem] ?? curata(stem), locatie: SUFIXE[ultim] }
  }
  return { nume: NUME[cheie] ?? curata(cheie), locatie: null }
}

function curata(cheie: string): string {
  const t = cheie.replace(/_/g, ' ').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

const nrEntreg = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nrZecimal = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function formateaza(value: unknown, unit?: string): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value ?? '—')
  switch (unit) {
    case 'RON': return `${nrEntreg.format(value)} lei`
    case 'pct': return `${nrZecimal.format(value)}%`
    case 'days': return `${nrEntreg.format(value)} ${Math.abs(value) === 1 ? 'zi' : 'zile'}`
    case 'count': return nrEntreg.format(Math.round(value))
    default: return nrEntreg.format(value)
  }
}

interface KpiObiect {
  value?: unknown
  unit?: string
  location_id?: number | null
  vs_last_period_pct?: number | null
  light?: Severity
}

function Variatie({ pct }: { pct: number }) {
  const urca = pct > 0
  // Minus adevărat (−), nu cratimă: la cifre, cratima se citește greșit.
  const text = `${nrZecimal.format(Math.abs(pct))}%`
  return (
    <span className={`whitespace-nowrap text-xs ${urca ? 'text-[var(--bun-text)]' : 'text-[var(--grav-text)]'}`}>
      {urca ? '↑' : '↓'} {text}
    </span>
  )
}

export function KpiRand({ cheie, brut }: { cheie: string; brut: unknown }) {
  const obiect = (brut && typeof brut === 'object' ? brut : null) as KpiObiect | null
  const { nume, locatie } = desparte(cheie)
  const locatieFinala = obiect?.location_id != null
    ? (LOCATII[obiect.location_id] ?? `locația ${obiect.location_id}`)
    : locatie

  const valoare = obiect ? formateaza(obiect.value, obiect.unit) : String(brut ?? '—')
  const variatie = obiect?.vs_last_period_pct

  return (
    <div className="flex items-start gap-2">
      {obiect?.light && <Bec nivel={obiect.light} className="mt-1.5" />}
      <div className="min-w-0">
        <p className="text-xs text-[var(--text-2)]">
          {nume}{locatieFinala ? ` · ${locatieFinala}` : ''}
        </p>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-semibold text-[var(--text)]">{valoare}</span>
          {typeof variatie === 'number' && Number.isFinite(variatie) && <Variatie pct={variatie} />}
        </p>
      </div>
    </div>
  )
}

// `max` pe prima pagină: acolo se citesc cifrele dimineața, nu se studiază
// raportul. Agentul trimite indicatorii în ordinea importanței, deci se taie
// de la coadă; lista întreagă rămâne în /rapoarte.
export function KpiLista({ kpis, max }: { kpis: Record<string, unknown>; max?: number }) {
  const toate = Object.keys(kpis ?? {})
  const chei = max ? toate.slice(0, max) : toate
  if (chei.length === 0) return null
  return (
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {chei.map((k) => <KpiRand key={k} cheie={k} brut={kpis[k]} />)}
    </div>
  )
}
