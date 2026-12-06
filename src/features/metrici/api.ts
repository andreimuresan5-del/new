// Cifrele zilnice și țintele.
//
// Tot ce se vede pe Acasă vine de aici, nu din raportul agentului. Un tablou
// care se uită la ultimul raport arată ce a ales agentul să scrie în ziua aia;
// unul care se uită la `cfo_metrics` arată ce s-a întâmplat.

import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'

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
      const { data, error } = await supabase
        .from('cfo_metrics')
        .select('day, location_id, metric, value, unit, source')
        .in('metric', chei)
        .order('day', { ascending: true })
        .limit(20000)
      if (error) throw error
      // `numeric` vine ca text din Postgres; adunat ca atare, lipește cifrele.
      return (data ?? []).map((m) => ({ ...m, value: Number(m.value) })) as Metrica[]
    },
  })
}

export function useTinte() {
  return useQuery({
    queryKey: ['cfo_targets'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_targets')
        .select('period_start, period_end, location_id, metric, value, unit, warn_value, crit_value, note')
        .order('period_start', { ascending: false })
      if (error) throw error
      return (data ?? []).map((t) => ({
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

// Indicatori care sunt RATE, nu cantități: nu se adună pe grup, se mediază.
// Unitatea nu e de ajuns ca să-i recunoști — „vânzări pe oră lucrată" are
// unitatea RON, dar 110 lei/oră la Astur și 150 la Drunken Rat nu fac 260
// lei/oră pe firmă. Prima dată caseta chiar scria 260.
const RATE = new Set([
  'revenue_per_labour_hour', 'avg_check', 'labour_cost_per_hour',
])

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
    const peGrup = randuri.find((m) => m.day === zi && m.metric === metric && m.location_id === null)
    if (peGrup) return peGrup.value
    const peLocatii = randuri.filter((m) => m.day === zi && m.metric === metric && m.location_id != null)
    if (peLocatii.length === 0) return null
    // Leii și bucățile se adună. Procentele, zilele, săptămânile și ratele NU:
    // food cost 36% la Astur și 28% la Drunken Rat nu fac 64% pe grup. Fără
    // media asta, caseta arăta un food cost de 63,5% și părea o catastrofă.
    const u = peLocatii[0].unit
    const seMediaza = u === 'pct' || u === 'days' || u === 'weeks' || RATE.has(metric)
    const total = peLocatii.reduce((s, m) => s + m.value, 0)
    return seMediaza ? total / peLocatii.length : total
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
