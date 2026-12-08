import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'
import { citesteTot } from '../../lib/paginare'

export interface ZiFlux {
  zi: string
  intrari: number
  iesiri: number
}

// Banii intrați și ieșiți pe zi, din extrasul bancar.
//
// Transferurile între conturile firmei sunt scoase: apar ca ieșire pe un cont și
// intrare pe altul, iar lăsate înăuntru ar umfla ambele coloane cu bani care
// n-au plecat nicăieri.
export function useFluxZilnic(zile = 30, conturi?: string[]) {
  return useQuery({
    queryKey: ['flux_zilnic', zile, (conturi ?? []).join(',')],
    queryFn: async () => {
      const de_la = new Date(Date.now() - zile * 86_400_000).toISOString().slice(0, 10)
      // Se citește pe pagini: `.limit(5000)` nu ridica plafonul de 1.000 al
      // Supabase, iar cererea n-avea nicio sortare — se alegeau 1.000 de
      // rânduri oarecare din fereastră și încasările ieșeau mai mici decât
      // erau. La ~30 de mișcări pe zi, 30 de zile ajungeau deja la plafon.
      // Sortarea merge până la `id`, ca ordinea să fie totală (vezi paginare.ts).
      const data = await citesteTot<{
        booking_date: string; direction: string; amount: string | number; currency: string
      }>((deLa, panaLa) => {
        let q = supabase
          .from('bank_transactions')
          .select('booking_date, direction, amount, currency')
          .eq('status', 'booked')
          .eq('is_internal', false)
          .gte('booking_date', de_la)
        if (conturi && conturi.length) q = q.in('account_id', conturi)
        return q
          .order('booking_date', { ascending: true })
          .order('id', { ascending: true })
          .range(deLa, panaLa)
      })

      const peZi = new Map<string, ZiFlux>()
      for (const t of data) {
        if (t.currency !== 'RON') continue
        const z = peZi.get(t.booking_date) ?? { zi: t.booking_date, intrari: 0, iesiri: 0 }
        if (t.direction === 'in') z.intrari += Number(t.amount)
        else z.iesiri += Number(t.amount)
        peZi.set(t.booking_date, z)
      }

      // Zilele fără nicio mișcare trebuie să existe în serie, altfel un weekend
      // liniștit dispare și graficul comprimă timpul.
      const out: ZiFlux[] = []
      for (let i = zile - 1; i >= 0; i--) {
        const zi = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10)
        out.push(peZi.get(zi) ?? { zi, intrari: 0, iesiri: 0 })
      }
      return out
    },
  })
}

// Soldul de acum față de cel mai vechi sold cunoscut din fereastră.
// Istoricul se umple pe zi ce trece; până atunci întoarce null în loc de 0,
// ca să nu arate „fără schimbare" acolo unde de fapt nu știm.
export function useVariatieSold(zile = 7) {
  return useQuery({
    queryKey: ['variatie_sold', zile],
    queryFn: async () => {
      const de_la = new Date(Date.now() - zile * 86_400_000).toISOString()
      // Sortat crescător și plafonat: odată ce istoricul depășește 1.000 de
      // rânduri în fereastră, s-ar fi luat cele mai VECHI, iar „soldul de
      // acum" ar fi fost de fapt unul stătut. Deci pe pagini.
      const data = await citesteTot<{
        account_id: string; balance: string | number; recorded_at: string
      }>((deLa, panaLa) => supabase
        .from('bank_balances_history')
        .select('account_id, balance, recorded_at')
        .gte('recorded_at', de_la)
        .order('recorded_at', { ascending: true })
        .order('id', { ascending: true })
        .range(deLa, panaLa))
      if (data.length === 0) return null

      const primul = new Map<string, number>()
      const ultimul = new Map<string, number>()
      for (const r of data) {
        if (!primul.has(r.account_id)) primul.set(r.account_id, Number(r.balance))
        ultimul.set(r.account_id, Number(r.balance))
      }
      // Cu un singur punct pe cont nu există variație de arătat.
      const zileAcoperite =
        (Date.parse(data[data.length - 1].recorded_at) - Date.parse(data[0].recorded_at)) / 86_400_000
      if (zileAcoperite < 1) return null

      let a = 0, b = 0
      for (const [cont, v] of primul) { a += v; b += ultimul.get(cont) ?? v }
      return { de_la: a, pana_la: b, diferenta: b - a, zile: Math.round(zileAcoperite) }
    },
  })
}
