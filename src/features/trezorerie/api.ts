// Registrul de casă și cel de avansuri.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export type Registru = 'casa' | 'avansuri'
export type StareMiscare = 'verificat' | 'de_lamurit'

export type TipMiscare =
  | 'incasare_vanzari' | 'incasare_avans' | 'plata_cu_document'
  | 'plata_neverificata' | 'depunere_banca' | 'corectie'

export const NUME_TIP: Record<TipMiscare, string> = {
  incasare_vanzari: 'Încasare din vânzări',
  incasare_avans: 'Încasare avans',
  plata_cu_document: 'Plată cu document',
  plata_neverificata: 'Plată neverificată',
  depunere_banca: 'Depunere la bancă',
  corectie: 'Corecție',
}

export interface Miscare {
  entry_key: string
  day: string
  time: string | null
  location_id: number
  register: Registru
  type: TipMiscare
  amount: number
  description: string | null
  has_document: boolean
  evidence_url: string | null
  source: 'symbai' | 'whatsapp'
  posted_by: string | null
  status: StareMiscare
  note: string | null
}

export interface SoldInitial {
  register: Registru
  location_id: number
  day: string
  amount: number
  set_by: string | null
}

export function useMiscari(registru: Registru) {
  return useQuery({
    queryKey: ['cfo_treasury_entries', registru],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_treasury_entries')
        .select('entry_key, day, time, location_id, register, type, amount, description, has_document, evidence_url, source, posted_by, status, note')
        .eq('register', registru)
        .order('day', { ascending: true })
        .order('time', { ascending: true, nullsFirst: true })
        .limit(5000)
      if (error) throw error
      return (data ?? []).map((m) => ({ ...m, amount: Number(m.amount) })) as Miscare[]
    },
  })
}

export function useSolduriInitiale() {
  return useQuery({
    queryKey: ['cfo_opening_balances'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_opening_balances')
        .select('register, location_id, day, amount, set_by')
      if (error) throw error
      return (data ?? []).map((s) => ({ ...s, amount: Number(s.amount) })) as SoldInitial[]
    },
  })
}

export function useSalveazaSoldInitial() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (s: { register: Registru; location_id: number; day: string; amount: number }) => {
      const { error } = await supabase.from('cfo_opening_balances').upsert({
        ...s,
        set_by: (profile?.name ?? 'necunoscut').toLowerCase(),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'register,location_id' })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cfo_opening_balances'] }),
  })
}

// Soldul după fiecare mișcare.
//
// Se calculează aici, nu se ține în baza de date: o corecție retroactivă (și
// agentul retrimite rânduri) ar lăsa toate soldurile de după ea greșite.
export interface MiscareCuSold extends Miscare { sold: number | null }

export function cuSolduri(
  miscari: Miscare[], solduri: SoldInitial[], registru: Registru,
): MiscareCuSold[] {
  // Ordinea cronologică e per locație: fiecare registru are soldul lui.
  const peLocatie = new Map<number, Miscare[]>()
  for (const m of miscari) {
    const l = peLocatie.get(m.location_id) ?? []
    l.push(m)
    peLocatie.set(m.location_id, l)
  }

  const rezultat = new Map<string, number | null>()
  for (const [locatie, lista] of peLocatie) {
    const start = solduri.find((s) => s.register === registru && s.location_id === locatie)
    let sold = start ? start.amount : null
    const ordonate = [...lista].sort(ordoneaza)
    for (const m of ordonate) {
      // Mișcările dinaintea zilei soldului inițial nu intră în el.
      if (start && m.day < start.day) { rezultat.set(m.entry_key, null); continue }
      if (sold == null) { rezultat.set(m.entry_key, null); continue }
      sold += m.amount
      rezultat.set(m.entry_key, sold)
    }
  }

  return miscari.map((m) => ({ ...m, sold: rezultat.get(m.entry_key) ?? null }))
}

export function ordoneaza(a: Miscare, b: Miscare): number {
  if (a.day !== b.day) return a.day < b.day ? -1 : 1
  const ta = a.time ?? '00:00'
  const tb = b.time ?? '00:00'
  if (ta !== tb) return ta < tb ? -1 : 1
  return a.entry_key < b.entry_key ? -1 : 1
}
