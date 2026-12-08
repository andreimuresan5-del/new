import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'
import { citesteTot } from '../../lib/paginare'

export interface Institution {
  id: string
  name: string
  status: 'active' | 'consent_expired' | 'error'
  psu_type: string
  consent_expires_at: string | null
  last_synced_at: string | null
  is_manual: boolean
}

export type AccountType = 'checking' | 'savings' | 'credit_line' | 'loan' | 'cash'

export interface Account {
  id: string
  institution_id: string
  name: string
  iban: string | null
  currency: string
  account_type: AccountType
  current_balance: number | null
  include_in_total: boolean
  is_manual: boolean
  updated_at: string
}

// Creditele sunt datorii. Nu se adună la banii din conturi, se arată separat.
export const DATORII: AccountType[] = ['loan', 'credit_line']

export interface Aspsp {
  name: string
  country: string
  logo: string | null
  beta: boolean
  psu_types: string[] | null
  maximum_consent_validity: number | null
}

export interface Transaction {
  id: string
  account_id: string
  amount: number
  currency: string
  direction: 'in' | 'out'
  description: string | null
  counterparty: string | null
  booking_date: string
  category_id: string | null
}

// Adresa la care banca ne trimite înapoi. NU se deduce din fereastra curentă:
// trebuie să fie identică cu cea înregistrată în panoul Enable Banking, altfel
// autorizarea e refuzată din start cu REDIRECT_URI_NOT_ALLOWED. Aplicația se
// deschide și de pe adrese de previzualizare, unde `window.location.origin` e
// altul — s-a întâmplat la prima încercare, pe 5 dec 2026.
// Pentru lucru local, se pune VITE_EB_REDIRECT_URL în `.env.local`, cu aceeași
// adresă înregistrată și acolo.
const EB_REDIRECT_URL =
  (import.meta.env.VITE_EB_REDIRECT_URL as string | undefined) ?? 'https://astur-cp.vercel.app'

async function callBanca<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('banca', { body })
  if (error) {
    // Edge Functions întorc textul erorii în corp, nu în `error.message`
    const detail = await (error as { context?: Response }).context?.text?.().catch(() => '')
    throw new Error(detail || error.message)
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error)
  return data as T
}

export function useInstitutions() {
  return useQuery({
    queryKey: ['bank_institutions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_institutions')
        .select('id, name, status, psu_type, consent_expires_at, last_synced_at, is_manual')
        .order('name')
      if (error) throw error
      return data as Institution[]
    },
  })
}

export function useAccounts() {
  return useQuery({
    queryKey: ['bank_accounts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('id, institution_id, name, iban, currency, account_type, current_balance, include_in_total, is_manual, updated_at')
        .order('name')
      if (error) throw error
      // Postgres trimite `numeric` ca text ("405095.06"). Lăsat așa, o adunare
      // de solduri lipește textele unul de altul și totalul iese NaN.
      return (data ?? []).map((a) => ({
        ...a,
        current_balance: a.current_balance == null ? null : Number(a.current_balance),
      })) as Account[]
    },
  })
}

export function useRecentTransactions(limit = 50) {
  return useQuery({
    queryKey: ['bank_transactions', limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_transactions')
        .select('id, account_id, amount, currency, direction, description, counterparty, booking_date, category_id')
        .order('booking_date', { ascending: false })
        .limit(limit)
      if (error) throw error
      return data as Transaction[]
    },
  })
}

// Lista băncilor vine de la Enable Banking prin funcția noastră, nu din baza de date.
export function useAspsps(enabled: boolean) {
  return useQuery({
    queryKey: ['aspsps', 'RO'],
    enabled,
    staleTime: 1000 * 60 * 60,
    queryFn: async () => {
      const res = await callBanca<{ aspsps: Aspsp[] }>({ action: 'aspsps', country: 'RO' })
      return res.aspsps
    },
  })
}

export function useStartAuth() {
  return useMutation({
    mutationFn: async (input: { aspsp: Aspsp; ibans?: string[] }) => {
      const res = await callBanca<{ url: string }>({
        action: 'auth',
        aspsp: { name: input.aspsp.name, country: input.aspsp.country },
        // Unele bănci dau consimțământ pe nimic dacă nu le ceri conturile
        // anume, chiar dacă omul le bifează la ele pe site.
        ibans: input.ibans ?? [],
        // Conturile firmei, nu ale unei persoane fizice.
        psu_type: 'business',
        max_validity: input.aspsp.maximum_consent_validity,
        // Rădăcina aplicației, nu /banca: acolo e trecută adresa în panoul lor.
        // Întoarcerea e prinsă în App.tsx și dusă mai departe la /banca.
        redirect_url: EB_REDIRECT_URL,
      })
      return res.url
    },
  })
}

export function useFinishAuth() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { code: string; state: string }) =>
      await callBanca<{ ok: boolean; bank: string; accounts: number }>({
        action: 'callback',
        code: input.code,
        state: input.state,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank_institutions'] })
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] })
    },
  })
}

// Recitește conturile unei bănci deja conectate.
//
// Conectarea poate reuși fără să aducă vreun cont — Banca Transilvania a făcut
// exact asta pe 8 dec 2026: sesiune validă până în iunie 2027, zero conturi,
// banca „nelegată" fără nicio eroare. Sincronizarea nopții nu repară asta: ea
// doar actualizează solduri pe conturi care există deja.
export interface ConturiRecitite {
  ok: boolean
  banci: { banca: string; conturi: number; chei: string[] }[]
}

export function useRecitesteConturi() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (banca?: string) =>
      await callBanca<ConturiRecitite>({ action: 'reciteste_conturile', banca: banca ?? null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank_institutions'] })
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] })
    },
  })
}

export function useSync() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('sync-banca', { body: {} })
      if (error) throw error
      return data as { ok: boolean; tranzactii_importate: number; probleme: string[] }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank_institutions'] })
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] })
      queryClient.invalidateQueries({ queryKey: ['bank_transactions'] })
    },
  })
}

// ---------------------------------------------------------------- conturi manuale

export function useAddManualAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      banca: string
      cont: string
      tip: AccountType
      currency: string
      sold: number
    }) => {
      // Refolosim banca dacă există deja una manuală cu același nume.
      const { data: existing } = await supabase
        .from('bank_institutions')
        .select('id')
        .eq('name', input.banca)
        .eq('is_manual', true)
        .maybeSingle()

      let institutionId = existing?.id as string | undefined
      if (!institutionId) {
        const { data, error } = await supabase
          .from('bank_institutions')
          .insert({ name: input.banca, is_manual: true, status: 'active' })
          .select('id')
          .single()
        if (error) throw error
        institutionId = data.id
      }

      const { data: cont, error } = await supabase
        .from('bank_accounts')
        .insert({
          institution_id: institutionId,
          name: input.cont,
          account_type: input.tip,
          currency: input.currency,
          current_balance: input.sold,
          is_manual: true,
          // Datoriile nu se adună la banii din conturi.
          include_in_total: !DATORII.includes(input.tip),
        })
        .select('id')
        .single()
      if (error) throw error

      await supabase.from('bank_balances_history')
        .insert({ account_id: cont.id, balance: input.sold })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank_institutions'] })
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] })
    },
  })
}

export function useUpdateManualBalance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; sold: number }) => {
      const { error } = await supabase
        .from('bank_accounts')
        .update({ current_balance: input.sold, updated_at: new Date().toISOString() })
        .eq('id', input.id)
      if (error) throw error
      // Și în istoric, ca să existe o curbă și pe cifrele scrise de om.
      await supabase.from('bank_balances_history')
        .insert({ account_id: input.id, balance: input.sold })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bank_accounts'] }),
  })
}

export function useDeleteManualAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('bank_accounts').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bank_accounts'] }),
  })
}

// Câte zile au trecut de când a fost scris soldul unui cont manual.
export function zileDeLaActualizare(updatedAt: string): number {
  return Math.floor((Date.now() - new Date(updatedAt).getTime()) / 86_400_000)
}

export function zileRamase(consentExpiresAt: string | null): number | null {
  if (!consentExpiresAt) return null
  const ms = new Date(consentExpiresAt).getTime() - Date.now()
  return Math.floor(ms / 86_400_000)
}


// Tranzacțiile unui cont (sau ale unei bănci), pe o perioadă. Folosit la
// nivelul 3, unde se vede extrasul propriu-zis.
export function useTranzactiiCont(conturi: string[], zile: number) {
  return useQuery({
    queryKey: ['bank_transactions', 'cont', conturi.join(','), zile],
    enabled: conturi.length > 0,
    queryFn: async () => {
      const de_la = new Date(Date.now() - zile * 86_400_000).toISOString().slice(0, 10)
      // `.limit(2000)` nu ridica plafonul de 1.000 al Supabase: pe o fereastră
      // mai lungă, cele mai vechi mișcări din ea dispăreau din extras fără
      // niciun semn. Se citește pe pagini, cu ordine totală (vezi paginare.ts).
      const data = await citesteTot<Record<string, unknown>>((deLa, panaLa) => supabase
        .from('bank_transactions')
        .select('id, account_id, amount, currency, direction, description, counterparty, counterparty_source, booking_date, bank_code, is_internal, category_id')
        .in('account_id', conturi)
        .gte('booking_date', de_la)
        .order('booking_date', { ascending: false })
        .order('id', { ascending: true })
        .range(deLa, panaLa))
      return data.map((t) => ({ ...t, amount: Number(t.amount) })) as unknown as (Transaction & {
        counterparty_source: string | null; bank_code: string | null; is_internal: boolean
      })[]
    },
  })
}
