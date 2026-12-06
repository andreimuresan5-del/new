// Creditele firmei și starea legăturii cu fiecare bancă.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import { DATORII, useAccounts, useInstitutions } from '../banca/api'

export type FelCredit = 'credit_termen_lung' | 'linie_credit' | 'leasing'

export const NUME_FEL: Record<FelCredit, string> = {
  credit_termen_lung: 'Credit pe termen lung',
  linie_credit: 'Linie de credit',
  leasing: 'Leasing',
}

export interface Credit {
  id: string
  bank: string
  kind: FelCredit
  label: string | null
  account_ref: string | null
  limit_amount: number | null
  balance: number | null
  balance_date: string | null
  monthly_payment: number | null
  due_day: number | null
  interest: string | null
  linked: boolean
  note: string | null
  set_by: string | null
}

// Băncile pe care le așteptăm. Una care nu e în baza de date nu „lipsește" —
// e nelegată, și asta trebuie să se vadă, altfel lichiditatea pare completă.
export const BANCI = ['ING', 'BT', 'BRD', 'ProCredit']

const nr = (v: unknown) => (v == null ? null : Number(v))

export function useCredite() {
  return useQuery({
    queryKey: ['cfo_credits'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_credits')
        .select('id, bank, kind, label, account_ref, limit_amount, balance, balance_date, monthly_payment, due_day, interest, linked, note, set_by')
        .order('bank')
      if (error) throw error
      return (data ?? []).map((c) => ({
        ...c,
        limit_amount: nr(c.limit_amount),
        balance: nr(c.balance),
        monthly_payment: nr(c.monthly_payment),
      })) as Credit[]
    },
  })
}

export function useSalveazaCredit() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: Partial<Credit> & { bank: string; kind: FelCredit }) => {
      const rand = {
        ...c,
        set_by: (profile?.name ?? 'necunoscut').toLowerCase(),
        updated_at: new Date().toISOString(),
      }
      const { error } = c.id
        ? await supabase.from('cfo_credits').update(rand).eq('id', c.id)
        : await supabase.from('cfo_credits').insert(rand)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cfo_credits'] }),
  })
}

export function useStergeCredit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cfo_credits').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cfo_credits'] }),
  })
}

// ---------- starea legăturii ----------

export type StareLegatura = 'proaspat' | 'vechi' | 'nelegat'

// Câte zile lucrătoare au trecut. Un extras de vineri citit luni nu e vechi:
// băncile nu lucrează sâmbăta.
export function zileLucratoare(de_la: Date, pana_la: Date): number {
  let n = 0
  const d = new Date(de_la)
  d.setHours(12, 0, 0, 0)
  const sfarsit = new Date(pana_la)
  sfarsit.setHours(12, 0, 0, 0)
  while (d < sfarsit) {
    d.setDate(d.getDate() + 1)
    const zi = d.getDay()
    if (zi !== 0 && zi !== 6) n += 1
  }
  return n
}

export function stareaLegaturii(ultimulExtras: string | null | undefined): StareLegatura {
  if (!ultimulExtras) return 'nelegat'
  const d = new Date(ultimulExtras)
  if (Number.isNaN(d.getTime())) return 'nelegat'
  return zileLucratoare(d, new Date()) <= 2 ? 'proaspat' : 'vechi'
}

export const CULOARE_STARE: Record<StareLegatura, string> = {
  proaspat: 'var(--bun)',
  vechi: 'var(--atentie)',
  nelegat: 'var(--grav)',
}

// Roșu la un credit NU înseamnă „ai un credit". Înseamnă că o rată e pe cale
// să nu fie plătită: scadența e în mai puțin de 3 zile și banii din conturi nu
// o acoperă. Un credit în grafic e o datorie, nu o urgență.
export function rataEInPericol(c: Credit, baniInConturi: number): boolean {
  if (!c.due_day || !c.monthly_payment) return false
  const azi = new Date()
  const scadenta = new Date(azi.getFullYear(), azi.getMonth(), c.due_day, 12)
  if (scadenta < azi) scadenta.setMonth(scadenta.getMonth() + 1)
  const zile = Math.ceil((scadenta.getTime() - azi.getTime()) / 86_400_000)
  return zile <= 3 && baniInConturi < c.monthly_payment
}

// Soldul propriu al unui cont curent, când banca are linie de credit legată.
//
// ING trimite UN SINGUR sold, de tip XPCD („Expected balance"), și acela
// include linia netrasă: 405k pe ecran sunt aproape în întregime credit
// neatins, nu bani ai firmei. Nu există câmp separat în API — verificat pe
// 06.12.2026, răspunsul conține o singură intrare.
//
// Deci soldul propriu se DEDUCE: afișat − (limită − folosit). E o deducție, nu
// o cifră primită de la bancă, și pagina spune asta.
export function soldPropriu(
  soldAfisat: number, linie: Credit | undefined,
): { valoare: number; dedus: boolean } {
  if (!linie || linie.limit_amount == null || linie.balance == null) {
    return { valoare: soldAfisat, dedus: false }
  }
  const netrasa = linie.limit_amount - linie.balance
  return { valoare: soldAfisat - netrasa, dedus: true }
}

export function linieDeCredit(credite: Credit[]): Credit | undefined {
  return credite.find((c) => c.kind === 'linie_credit')
}

// Fondurile proprii ale firmei: banii din conturi, FĂRĂ linia de credit netrasă.
//
// Se folosește și pe Acasă, și în tabul Bănci. Dacă ar fi calculat în două
// locuri, Acasă ar putea arăta 405k și Bănci −452 pentru aceeași zi — iar un
// tablou care se contrazice singur nu se mai citește.
export function useFonduriProprii() {
  const institutii = useInstitutions()
  const conturi = useAccounts()
  const credite = useCredite()

  const curente = (conturi.data ?? []).filter(
    (a) => a.currency === 'RON' && !DATORII.includes(a.account_type) && a.include_in_total,
  )

  let total = 0
  let dedus = false
  for (const nume of BANCI) {
    const inst = (institutii.data ?? []).find((i) => i.name.toUpperCase().includes(nume.toUpperCase()))
    if (!inst) continue
    const afisat = curente.filter((a) => a.institution_id === inst.id)
      .reduce((s, a) => s + (a.current_balance ?? 0), 0)
    const linie = linieDeCredit((credite.data ?? []).filter((c) => c.bank === nume))
    const p = soldPropriu(afisat, linie)
    if (p.dedus) dedus = true
    total += p.valoare
  }

  return {
    valoare: total,
    dedus,
    seIncarca: institutii.isLoading || conturi.isLoading || credite.isLoading,
  }
}


// Cât de veche e suma trasă din linie.
//
// E o cifră scrisă de om, la o dată fixă. Dacă linia s-a mai tras între timp
// și nimeni n-a actualizat-o, fondurile proprii ies greșit cu exact atât — iar
// diferența n-are cum să se vadă singură. De aceea data se afișează mereu, și
// peste o săptămână devine avertisment.
export function vechimeaSumeiTrase(linie: Credit | undefined): {
  zi: string | null; zile: number | null; veche: boolean
} {
  if (!linie?.balance_date || linie.balance == null) {
    return { zi: null, zile: null, veche: false }
  }
  // Zile calendaristice, nu milisecunde: o dată de azi comparată cu ora curentă
  // dădea „acum −1 zile", pentru că ora fixă de prânz era încă în viitor.
  const azi = new Date()
  const aziZi = Date.UTC(azi.getFullYear(), azi.getMonth(), azi.getDate())
  const [an, luna, zi_] = linie.balance_date.split('-').map(Number)
  const atunci = Date.UTC(an, luna - 1, zi_)
  const zile = Math.max(0, Math.round((aziZi - atunci) / 86_400_000))
  return { zi: linie.balance_date, zile, veche: zile > 7 }
}
