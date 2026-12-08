// Cifrele zilnice și țintele.
//
// Tot ce se vede pe Acasă vine de aici, nu din raportul agentului. Un tablou
// care se uită la ultimul raport arată ce a ales agentul să scrie în ziua aia;
// unul care se uită la `cfo_metrics` arată ce s-a întâmplat.

import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'
import { citesteTot } from '../../lib/paginare'

export interface Metrica {
  day: string
  location_id: number | null
  metric: string
  value: number
  unit: 'RON' | 'pct' | 'count' | 'days' | 'weeks'
  source: string
}

export interface Tinta {
  period_start: string
  period_end: string
  location_id: number | null
  metric: string
  value: number | null
  unit: 'RON' | 'pct' | 'count' | 'days' | 'weeks' | null
  warn_value: number | null
  crit_value: number | null
  note: string | null
}

// Istoricul se ia o dată și se ține în cache: paginile îl felie cum au nevoie.
// Sunt câteva mii de rânduri, nu merită o cerere pe casetă.
export function useMetrici(metrics: string[]) {
  const chei = [...metrics].sort()
  return useQuery({
    queryKey: ['cfo_metrics', chei.join(',')],
    queryFn: async () => {
      // Sortarea trebuie să fie totală, nu doar după zi: cheia tabelului e
      // (day, location_id, metric), iar o zi are mai multe rânduri. Cu
      // departajarea lipsă, ordinea dintre rândurile aceleiași zile nu e
      // garantată de la o pagină la alta, și paginarea ar putea sări unele
      // rânduri și dubla altele.
      const data = await citesteTot<Omit<Metrica, 'value'> & { value: string | number }>(
        (deLa, panaLa) => supabase
          .from('cfo_metrics')
          .select('day, location_id, metric, value, unit, source')
          .in('metric', chei)
          .order('day', { ascending: true })
          .order('metric', { ascending: true })
          .order('location_id', { ascending: true, nullsFirst: true })
          .range(deLa, panaLa),
      )
      // `numeric` vine ca text din Postgres; adunat ca atare, lipește cifrele.
      return data.map((m) => ({ ...m, value: Number(m.value) })) as Metrica[]
    },
  })
}

export function useTinte() {
  return useQuery({
    queryKey: ['cfo_targets'],
    queryFn: async () => {
      const data = await citesteTot<Omit<Tinta, 'value' | 'warn_value' | 'crit_value'> & {
        value: string | number | null
        warn_value: string | number | null
        crit_value: string | number | null
      }>((deLa, panaLa) => supabase
        .from('cfo_targets')
        .select('period_start, period_end, location_id, metric, value, unit, warn_value, crit_value, note')
        .order('period_start', { ascending: false })
        .order('metric', { ascending: true })
        .order('location_id', { ascending: true, nullsFirst: true })
        .range(deLa, panaLa))
      return data.map((t) => ({
        ...t,
        value: t.value == null ? null : Number(t.value),
        warn_value: t.warn_value == null ? null : Number(t.warn_value),
        crit_value: t.crit_value == null ? null : Number(t.crit_value),
      })) as Tinta[]
    },
  })
}

// ---------- felii peste rânduri ----------

export function ziua(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
}

export function azi(): string { return ziua(new Date()) }

export function cuZile(zi: string, n: number): string {
  const d = new Date(`${zi}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function cuAni(zi: string, n: number): string {
  const d = new Date(`${zi}T12:00:00Z`)
  d.setUTCFullYear(d.getUTCFullYear() + n)
  return d.toISOString().slice(0, 10)
}

export function inceputDeLuna(zi: string): string { return `${zi.slice(0, 7)}-01` }

// Cum se calculează valoarea pe GRUP când agentul n-a trimis rândul pe grup.
//
// Leii și bucățile se adună. Procentele și ratele NU se mediază simplu: dacă
// Astur face 6k cu un prime cost de 72% și Drunken Rat face 12k cu 60%, media
// simplă dă 66%, dar adevărul e 64% — locația mare trage mai tare. Diferența
// pare mică; pe o decizie de preț nu e.
//
// Iar unde ponderea lipsește, NU se inventează o medie: se întoarce null, iar
// caseta scrie „fără date încă". O cifră aproximativă într-un tablou de decizie
// e mai periculoasă decât o casetă goală.
type Agregare =
  | { fel: 'suma' }
  | { fel: 'pondere'; cu: string }
  | { fel: 'yoy'; cu: string[] }
  | { fel: 'raport'; sus: string; jos: string }
  | { fel: 'pe_ore' }
  | { fel: 'doar_grup' }

const AGREGARE: Record<string, Agregare> = {
  // ponderate cu vânzările locației
  prime_cost_pct: { fel: 'pondere', cu: 'revenue_net' },
  food_cost_real: { fel: 'pondere', cu: 'revenue_net' },
  food_cost_theoretic: { fel: 'pondere', cu: 'revenue_net' },
  house_comps_pct: { fel: 'pondere', cu: 'revenue_net' },
  purchases_to_sales: { fel: 'pondere', cu: 'revenue_net' },
  delivery_share: { fel: 'pondere', cu: 'revenue_net' },
  ebitda_mtd_pct: { fel: 'pondere', cu: 'revenue_net' },
  revenue_4w_trend_pct: { fel: 'pondere', cu: 'revenue_net' },
  labour_cost_pct: { fel: 'pondere', cu: 'revenue_net' },
  consumables_pct: { fel: 'pondere', cu: 'revenue_net' },
  margin: { fel: 'pondere', cu: 'revenue_net' },

  // Marja meniului zilei pe grup = Σ profit / Σ venit. Ponderată cu venitul dă
  // exact asta; media simplă a două marje ar da altceva.
  mz_margin: { fel: 'pondere', cu: 'mz_revenue' },

  // Creșterea față de anul trecut se ponderează cu ANUL TRECUT, nu cu acum.
  // Astur 4k→6k (+50%) și Drunken Rat 14k→12k (−14%) fac 18k față de 18k, adică
  // 0%. Ponderat cu vânzările de acum ar ieși +7% — o creștere care nu există.
  //
  // Ponderile sunt scrise în ordinea în care se încearcă. Rândul yoy e
  // săptămânal (ziua = duminica), deci ponderea lui e tot săptămânală:
  // `revenue_net` din aceeași zi ar fi vânzarea de duminică, nu a săptămânii.
  // `revenue_net` rămâne a doua variantă, pentru ziua în care ar veni un yoy
  // zilnic. Se ia prima pondere pe care o au TOATE locațiile — amestecate,
  // numitorul n-ar mai însemna nimic.
  revenue_yoy_pct: { fel: 'yoy', cu: ['revenue_week', 'revenue_net'] },
  guests_yoy_pct: { fel: 'yoy', cu: ['orders_week', 'orders'] },

  // rapoarte: suma de sus împărțită la suma de jos
  avg_check: { fel: 'raport', sus: 'revenue_net', jos: 'orders' },

  // vânzări pe oră lucrată: Σ vânzări / Σ ore, cu orele deduse din rata fiecărei
  // locații. Media simplă dădea 260 lei/oră din 110 și 150.
  revenue_per_labour_hour: { fel: 'pe_ore' },

  // acoperirea cu bani e a firmei, nu a unei locații: nu se compune din bucăți
  cash_runway_weeks: { fel: 'doar_grup' },
  cash_runway_line_weeks: { fel: 'doar_grup' },
  cash_runway_days: { fel: 'doar_grup' },
  runway_days: { fel: 'doar_grup' },
  stock_days: { fel: 'doar_grup' },
}

function agregarea(metric: string, unit: Metrica['unit']): Agregare {
  const scrisa = AGREGARE[metric]
  if (scrisa) return scrisa
  // Leii și bucățile se adună; orice altă unitate fără regulă scrisă rămâne a
  // agentului — mai bine lipsește decât să fie compusă greșit.
  return unit === 'RON' || unit === 'count' ? { fel: 'suma' } : { fel: 'doar_grup' }
}

// Valorile unui metric pe locații, într-o zi.
function peLocatiiInZi(randuri: Metrica[], metric: string, zi: string): Metrica[] {
  return randuri.filter((m) => m.day === zi && m.metric === metric && m.location_id != null)
}

function potrivit(m: Metrica, metric: string, locatie: number | null | 'oricare'): boolean {
  if (m.metric !== metric) return false
  if (locatie === 'oricare') return true
  return m.location_id === locatie
}

// Valoarea unei zile. `locatie: 'grup'` adună locațiile dacă nu există rând pe
// grup — agentul poate trimite oricum, iar pagina nu trebuie să depindă de asta.
export function valoareaZilei(
  randuri: Metrica[], metric: string, zi: string, locatie: number | null | 'grup',
): number | null {
  if (locatie === 'grup') {
    // Rândul trimis de agent pe grup bate orice calcul al nostru: el știe ce a
    // măsurat, noi doar recompunem când lipsește.
    const peGrup = randuri.find((m) => m.day === zi && m.metric === metric && m.location_id === null)
    if (peGrup) return peGrup.value

    // Rapoartele se calculează din componentele lor, chiar dacă metricul în
    // sine n-are rânduri pe locații: bonul mediu pe grup e Σ vânzări / Σ
    // comenzi, indiferent dacă agentul a trimis sau nu bonul mediu per locație.
    const scrisa = AGREGARE[metric]
    if (scrisa?.fel === 'raport') {
      const sus = peLocatiiInZi(randuri, scrisa.sus, zi)
      const jos = peLocatiiInZi(randuri, scrisa.jos, zi)
      if (sus.length === 0 || jos.length === 0) return null
      const totalJos = jos.reduce((s, m) => s + m.value, 0)
      return totalJos === 0 ? null : sus.reduce((s, m) => s + m.value, 0) / totalJos
    }

    const peLocatii = peLocatiiInZi(randuri, metric, zi)
    if (peLocatii.length === 0) return null

    const cum = agregarea(metric, peLocatii[0].unit)

    if (cum.fel === 'doar_grup') return null
    if (cum.fel === 'suma') return peLocatii.reduce((s, m) => s + m.value, 0)

    if (cum.fel === 'yoy') {
      // Baza de anul trecut nu stă în `cfo_metrics`: se deduce din cifra de
      // acum și din procentul locației, acum_i / (1 + pct_i/100). Dacă unei
      // locații îi lipsește cifra de acum, sau procentul ei spune că anul
      // trecut era zero ori negativ, grupul n-are yoy — nu îl aproximăm.
      for (const numePondere of cum.cu) {
        const ponderi = peLocatiiInZi(randuri, numePondere, zi)
        let acum = 0
        let anTrecut = 0
        let completa = true
        for (const m of peLocatii) {
          const v = ponderi.find((x) => x.location_id === m.location_id)?.value
          const factor = 1 + m.value / 100
          if (v == null || factor <= 0) { completa = false; break }
          acum += v
          anTrecut += v / factor
        }
        if (!completa) continue
        return anTrecut === 0 ? null : (acum / anTrecut - 1) * 100
      }
      return null
    }

    if (cum.fel === 'pondere') {
      let sus = 0
      let jos = 0
      for (const m of peLocatii) {
        const greutate = peLocatiiInZi(randuri, cum.cu, zi)
          .find((x) => x.location_id === m.location_id)?.value
        // Fără ponderea unei locații nu există medie corectă. Nu o aproximăm.
        if (greutate == null) return null
        sus += m.value * greutate
        jos += greutate
      }
      return jos === 0 ? null : sus / jos
    }

    // Vânzări pe oră: orele fiecărei locații se deduc din vânzările ei
    // împărțite la rata ei, iar grupul e suma vânzărilor pe suma orelor.
    let vanzari = 0
    let ore = 0
    for (const m of peLocatii) {
      const v = peLocatiiInZi(randuri, 'revenue_net', zi)
        .find((x) => x.location_id === m.location_id)?.value
      if (v == null || m.value <= 0) return null
      vanzari += v
      ore += v / m.value
    }
    return ore === 0 ? null : vanzari / ore
  }
  const r = randuri.find((m) => m.day === zi && potrivit(m, metric, locatie))
  return r ? r.value : null
}

// Suma pe un interval închis.
export function suma(
  randuri: Metrica[], metric: string, de_la: string, pana_la: string, locatie: number | null | 'grup',
): number | null {
  const zile = new Set<string>()
  for (const m of randuri) {
    if (m.metric !== metric) continue
    if (m.day < de_la || m.day > pana_la) continue
    zile.add(m.day)
  }
  if (zile.size === 0) return null
  let total = 0
  for (const zi of zile) total += valoareaZilei(randuri, metric, zi, locatie) ?? 0
  return total
}

export function zileCuDate(
  randuri: Metrica[], metric: string, de_la: string, pana_la: string, locatie: number | null | 'grup',
): number {
  const zile = new Set<string>()
  for (const m of randuri) {
    if (m.metric !== metric) continue
    if (m.day < de_la || m.day > pana_la) continue
    if (locatie !== 'grup' && m.location_id !== locatie) continue
    zile.add(m.day)
  }
  return zile.size
}

// Ultima valoare cunoscută, oricât de veche, plus ziua ei. Un food cost
// săptămânal n-are rând „ieri"; dacă am cere ieri, caseta ar fi mereu goală.
export function ultima(
  randuri: Metrica[], metric: string, locatie: number | null | 'grup',
): { zi: string; valoare: number } | null {
  const zile = [...new Set(randuri.filter((m) => m.metric === metric).map((m) => m.day))].sort()
  for (let i = zile.length - 1; i >= 0; i--) {
    const v = valoareaZilei(randuri, metric, zile[i], locatie)
    if (v != null) return { zi: zile[i], valoare: v }
  }
  return null
}

// Seria zilnică, pentru grafic.
export function serie(
  randuri: Metrica[], metric: string, de_la: string, pana_la: string, locatie: number | null | 'grup',
): { zi: string; valoare: number }[] {
  const zile = [...new Set(
    randuri.filter((m) => m.metric === metric && m.day >= de_la && m.day <= pana_la).map((m) => m.day),
  )].sort()
  return zile
    .map((zi) => ({ zi, valoare: valoareaZilei(randuri, metric, zi, locatie) }))
    .filter((x): x is { zi: string; valoare: number } => x.valoare != null)
}

// Ținta în vigoare azi pentru un indicator și o locație.
export function tintaCurenta(
  tinte: Tinta[], metric: string, locatie: number | null, zi = azi(),
): Tinta | null {
  return tinte.find((t) =>
    t.metric === metric && t.location_id === locatie
    && t.period_start <= zi && t.period_end >= zi) ?? null
}

// Ce locații au date pentru un indicator într-un interval. Serveşte la o
// comparație cinstită: dacă anul trecut avem doar Astur, iar anul ăsta avem
// ambele, raportul dintre ele nu înseamnă creștere.
export function locatiiCuDate(
  randuri: Metrica[], metric: string, de_la: string, pana_la: string,
): Set<number | null> {
  const s = new Set<number | null>()
  for (const m of randuri) {
    if (m.metric !== metric) continue
    if (m.day < de_la || m.day > pana_la) continue
    s.add(m.location_id)
  }
  return s
}
