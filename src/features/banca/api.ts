import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'

export interface Institution {
  id: string
  name: string
  status: 'active' | 'consent_expired' | 'error'
  psu_type: string
  consent_expires_at: string | null
  last_synced_at: string | null
}

export interface Account {
  id: string
  institution_id: string
  name: string
  iban: string | null
  currency: string
  current_balance: number | null
  include_in_total: boolean
  updated_at: string
}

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
        .select('id, name, status, psu_type, consent_expires_at, last_synced_at')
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
        .select('id, institution_id, name, iban, currency, current_balance, include_in_total, updated_at')
        .order('name')
      if (error) throw error
      return data as Account[]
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
    mutationFn: async (input: { aspsp: Aspsp }) => {
      const res = await callBanca<{ url: string }>({
        action: 'auth',
        aspsp: { name: input.aspsp.name, country: input.aspsp.country },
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

export function zileRamase(consentExpiresAt: string | null): number | null {
  if (!consentExpiresAt) return null
  const ms = new Date(consentExpiresAt).getTime() - Date.now()
  return Math.floor(ms / 86_400_000)
}
