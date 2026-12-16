// Furnizorii: cât e restant, de când, și ce se plătește săptămâna asta.
//
// Fără comutator de locație: datoriile sunt ale firmei. O factură de la
// Hidroelectrica nu e „a Asturului" doar fiindcă becul arde acolo.

import { useMemo } from 'react'
import type { Report } from '../cfo/api'
import {
  casetaProaspata, caseteNecunoscute, type CasetaProaspata,
} from '../cfo/caseteProaspete'
import { useReports } from '../cfo/api'
import { useMetrici, ultima, type Metrica } from '../metrici/api'
import { saptamaniFinantare } from './finantare'

// Re-exportate de aici fiindcă pagina le cere din `./api`.
export { saptamaniFinantare } from './finantare'
export type { SaptamanaFinantare } from './finantare'

export const METRICI_FURNIZORI = [
  'overdue_payables', 'overdue_30plus', 'overdue_60plus', 'debt_due_30d',
  'purchases_month', 'dpo_real_days', 'dpo_contract_days', 'paid_early_avg',
  'suppliers_red',
  // Golul de finanțare și vecinii lui, scriși săptămânal, pe grup.
  'supplier_financing_gap', 'payables_goods', 'stock_coverage_pct',
  'stock_days_total', 'supplier_days', 'cash_cycle_days', 'payables_sales_days',
]

// Fiecare casetă se ia din cel mai nou raport care o conține, nu dintr-un
// singur raport ales la început. `furnizori` se scrie și zilnic, iar
// `furnizori-plan` doar săptămânal: legate de același raport, ori cifra mare ar
// fi veche de o săptămână, ori planul ar lipsi. Așa, fiecare e cea mai proaspătă
// și își poartă data ei.
// Delegă la regula comună (`../cfo/caseteProaspete`), ca toate taburile să
// aleagă casetele la fel. Aici nu există comutator de locație: casetele sunt
// ale firmei, deci se cer mereu pe grup.
export type CasetaCuRaport = CasetaProaspata

export function ceaMaiNoua(rapoarte: Report[], id: string): CasetaCuRaport | null {
  return casetaProaspata(rapoarte, id, 'grup')
}

// ---------- vechimea restanțelor ----------

export interface Banda {
  nume: string
  lei: number
  culoare: string
}

export interface Vechime {
  benzi: Banda[]
  total: number
  zi: string
  // Când lipsește `overdue_60plus`, nu despărțim 30–60 de 60+: diferența ar
  // fi o invenție. Se arată o bandă „peste 30" și se scrie de ce.
  fara60: boolean
  // Cifrele nu se potrivesc între ele (o bandă ar ieși negativă).
  neverosimil: boolean
}

export function vechimea(randuri: Metrica[]): Vechime | null {
  const total = ultima(randuri, 'overdue_payables', 'grup')
  if (!total) return null
  const peste30 = ultima(randuri, 'overdue_30plus', 'grup')
  const peste60 = ultima(randuri, 'overdue_60plus', 'grup')

  if (!peste30) {
    return {
      benzi: [{ nume: 'restant', lei: total.valoare, culoare: 'var(--serie-1)' }],
      total: total.valoare, zi: total.zi, fara60: true, neverosimil: false,
    }
  }

  const sub30 = total.valoare - peste30.valoare
  const intre = peste60 ? peste30.valoare - peste60.valoare : null
  const neverosimil = sub30 < 0 || (intre != null && intre < 0)

  const benzi: Banda[] = [
    { nume: '0–30 zile', lei: Math.max(sub30, 0), culoare: 'var(--bun)' },
  ]
  if (peste60 && intre != null) {
    benzi.push({ nume: '30–60 zile', lei: Math.max(intre, 0), culoare: 'var(--atentie)' })
    benzi.push({ nume: 'peste 60 de zile', lei: peste60.valoare, culoare: 'var(--grav)' })
  } else {
    benzi.push({ nume: 'peste 30 de zile', lei: peste30.valoare, culoare: 'var(--atentie)' })
  }

  return {
    benzi, total: total.valoare, zi: total.zi,
    fara60: !peste60, neverosimil,
  }
}

// ---------- planul de plată ----------

export interface RandPlan { ce: string; lei: string; total: boolean }
export interface SaptamanaPlan {
  eticheta: string
  randuri: RandPlan[]
  total: string | null
  incepe: string | null
  sfarseste: string | null
}

function faraIngrosare(s: string): string {
  return s.replace(/\*\*/g, '').trim()
}

// Data de început și de sfârșit a unei etichete „07–13.12" sau „28.12–03.01".
// Anul nu e scris nicăieri, deci se ia cel de acum; o săptămână care ar cădea
// mult în urmă e de la începutul anului următor (28.12–03.01).
function interval(eticheta: string, azi: string): { de_la: string; pana_la: string } | null {
  const m = eticheta.match(/(\d{1,2})(?:\.(\d{1,2}))?\s*[–—-]\s*(\d{1,2})\.(\d{1,2})/)
  if (!m) return null
  const [, z1, l1, z2, l2] = m
  const an = Number(azi.slice(0, 4))
  const lunaStart = Number(l1 ?? l2)
  const lunaFinal = Number(l2)
  const zi = (a: number, l: number, z: number) =>
    `${a}-${String(l).padStart(2, '0')}-${String(z).padStart(2, '0')}`
  let de_la = zi(an, lunaStart, Number(z1))
  // 28.12–03.01: sfârșitul e în anul următor.
  let pana_la = zi(lunaFinal < lunaStart ? an + 1 : an, lunaFinal, Number(z2))
  // Un plan scris în decembrie pentru ianuarie: luna e mai mică decât cea de
  // acum, deci e anul care vine.
  if (pana_la < azi && Number(azi.slice(5, 7)) - lunaStart > 6) {
    de_la = zi(an + 1, lunaStart, Number(z1))
    pana_la = zi(lunaFinal < lunaStart ? an + 2 : an + 1, lunaFinal, Number(z2))
  }
  return { de_la, pana_la }
}

// Planul se CITEȘTE din tabelul scris de agent, nu se calculează din el:
// celulele se arată așa cum le-a scris, nu se adună și nu se compară. Singurul
// lucru dedus e intervalul săptămânii, și doar ca să știm pe care s-o scoatem
// în față — dacă nu se poate citi, nu se scoate niciuna.
export function planDinTabel(details_md: string | undefined, azi: string): SaptamanaPlan[] | null {
  if (!details_md) return null
  const linii = details_md.split('\n').map((l) => l.trim())
  const iCap = linii.findIndex((l) => /^\|/.test(l) && /s[ăa]pt[ăa]m[âa]n/i.test(l))
  if (iCap < 0) return null

  const saptamani: SaptamanaPlan[] = []
  for (let i = iCap + 1; i < linii.length; i++) {
    const l = linii[i]
    if (!l.startsWith('|')) {
      if (saptamani.length > 0) break
      continue
    }
    if (/^\|[\s|:-]+\|$/.test(l)) continue
    const celule = l.split('|').slice(1, -1).map(faraIngrosare)
    if (celule.length < 2) continue
    const [eticheta, ce, lei] = [celule[0], celule[1] ?? '', celule[2] ?? '']

    if (eticheta) {
      const iv = interval(eticheta, azi)
      saptamani.push({
        eticheta, randuri: [], total: null,
        incepe: iv?.de_la ?? null, sfarseste: iv?.pana_la ?? null,
      })
    }
    const s = saptamani[saptamani.length - 1]
    if (!s) continue
    const eTotal = /total/i.test(ce)
    if (eTotal) s.total = lei
    else if (ce) s.randuri.push({ ce, lei, total: false })
  }

  return saptamani.length > 0 ? saptamani : null
}

// Care săptămână se scoate în față: cea care cuprinde ziua de azi; dacă
// niciuna, prima care începe după azi. Altfel, niciuna.
export function saptamanaDeAcum(saptamani: SaptamanaPlan[], azi: string): number {
  const acum = saptamani.findIndex((s) => s.incepe && s.sfarseste && s.incepe <= azi && azi <= s.sfarseste)
  if (acum >= 0) return acum
  return saptamani.findIndex((s) => s.incepe && s.incepe > azi)
}

// ---------- graficul ----------

export interface MasuratoareRestante {
  zi: string
  total: number
  peste30: number | null
}

export function serieRestante(randuri: Metrica[]): MasuratoareRestante[] {
  const zile = [...new Set(
    randuri.filter((m) => m.metric === 'overdue_payables' && m.location_id == null).map((m) => m.day),
  )].sort()
  return zile.map((zi) => ({
    zi,
    total: randuri.find((m) => m.metric === 'overdue_payables' && m.day === zi && m.location_id == null)!.value,
    peste30: randuri.find((m) => m.metric === 'overdue_30plus' && m.day === zi && m.location_id == null)?.value ?? null,
  }))
}

// ---------- cumpărările pe lună ----------

export interface LunaCumparari {
  zi: string
  astur: number | null
  dr: number | null
  total: number
}

// `purchases_month` se scrie în ultima zi a lunii, pe locații. Lunile se iau
// din rândurile existente, nu dintr-un calendar: o lună fără facturi n-are
// bară, nu una de zero.
export function cumparariPeLuni(randuri: Metrica[], cate = 5): LunaCumparari[] {
  const zile = [...new Set(randuri.filter((m) => m.metric === 'purchases_month').map((m) => m.day))].sort()
  const ultimele = zile.slice(-cate)
  return ultimele.map((zi) => {
    const la = (l: number) => randuri.find(
      (m) => m.metric === 'purchases_month' && m.day === zi && m.location_id === l,
    )?.value ?? null
    const astur = la(1)
    const dr = la(2)
    const peGrup = randuri.find(
      (m) => m.metric === 'purchases_month' && m.day === zi && m.location_id == null,
    )?.value
    return { zi, astur, dr, total: peGrup ?? (astur ?? 0) + (dr ?? 0) }
  })
}

// Cifrele mici de lângă secțiuni. Lipsă, nu se afișează nimic: sunt detalii
// pe lângă o casetă care poartă deja cifra principală, nu goluri de umplut.
export interface CifreTermene {
  dpoReal: number | null
  dpoContract: number | null
  platitInainte: number | null
  furnizoriRosii: number | null
}

export function cifreTermene(randuri: Metrica[]): CifreTermene {
  const ia = (metric: string) => ultima(randuri, metric, 'grup')?.valoare ?? null
  return {
    dpoReal: ia('dpo_real_days'),
    dpoContract: ia('dpo_contract_days'),
    platitInainte: ia('paid_early_avg'),
    furnizoriRosii: ia('suppliers_red'),
  }
}

// ---------- totul la un loc ----------

export function useFurnizori(azi: string) {
  const rapoarte = useReports()
  const metrici = useMetrici(METRICI_FURNIZORI)

  return useMemo(() => {
    const toate = rapoarte.data ?? []
    const plan = ceaMaiNoua(toate, 'furnizori-plan')
    const saptamani = planDinTabel(plan?.c.details_md, azi)

    // Agentul a trecut de la `furnizori-termene` la `furnizori-termene-convenite`
    // fără să anunțe, iar pagina căuta numai numele vechi: caseta a dispărut
    // din ecran săptămâni la rând. Le acceptăm pe amândouă; dacă vin ambele,
    // câștigă numele nou.
    const termene = ceaMaiNoua(toate, 'furnizori-termene-convenite')
      ?? ceaMaiNoua(toate, 'furnizori-termene')

    const asezate = [
      'furnizori', 'furnizori-stoc', 'furnizori-vechime', 'furnizori-harta',
      'furnizori-termene-convenite', 'furnizori-termene',
      'furnizori-cumparari', 'furnizori-cumparari-astur', 'furnizori-cumparari-dr',
      'furnizori-top', 'furnizori-scadente', 'furnizori-plan',
    ]

    return {
      cifra: ceaMaiNoua(toate, 'furnizori'),
      // Golul de finanțare: datoriile la furnizorii de marfă minus stocul.
      stoc: ceaMaiNoua(toate, 'furnizori-stoc'),
      vechimeCaseta: ceaMaiNoua(toate, 'furnizori-vechime'),
      harta: ceaMaiNoua(toate, 'furnizori-harta'),
      termene,
      // Tot ce mai trimite agentul pe tabul ăsta și pagina n-așază anume.
      altele: caseteNecunoscute(toate, 'furnizori', asezate),
      cumparari: ceaMaiNoua(toate, 'furnizori-cumparari'),
      cumparariAstur: ceaMaiNoua(toate, 'furnizori-cumparari-astur'),
      cumparariDr: ceaMaiNoua(toate, 'furnizori-cumparari-dr'),
      luni: cumparariPeLuni(metrici.data ?? []),
      cifre: cifreTermene(metrici.data ?? []),
      top: ceaMaiNoua(toate, 'furnizori-top'),
      scadente: ceaMaiNoua(toate, 'furnizori-scadente'),
      plan,
      saptamani,
      acum: saptamani ? saptamanaDeAcum(saptamani, azi) : -1,
      vechime: vechimea(metrici.data ?? []),
      restante: serieRestante(metrici.data ?? []),
      finantare: saptamaniFinantare(metrici.data ?? []),
      seIncarca: rapoarte.isLoading || metrici.isLoading,
    }
  }, [rapoarte.data, rapoarte.isLoading, metrici.data, metrici.isLoading, azi])
}
