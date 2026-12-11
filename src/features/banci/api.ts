// Creditele firmei și starea legăturii cu fiecare bancă.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import { DATORII, useAccounts, useInstitutions } from '../banca/api'
import { ultima, useMetrici, ziua } from '../metrici/api'
import { alegeSumaTrasa, disponibilPeLinie, fonduriCont, type AlegereSumaTrasa } from './sumaTrasa'

// Re-exportate de aici fiindcă restul aplicației le cere din `./api`.
export { alegeSumaTrasa, disponibilPeLinie, fonduriCont, zileIntre } from './sumaTrasa'
export type { AlegereSumaTrasa, FonduriCont } from './sumaTrasa'

export type FelCredit = 'credit_termen_lung' | 'linie_credit' | 'leasing'

export const NUME_FEL: Record<FelCredit, string> = {
  credit_termen_lung: 'Credit pe termen lung',
  linie_credit: 'Linie de credit',
  leasing: 'Leasing',
}

export interface Credit {
  id: string
  bank: string
  // Contul din care se scade linia netrasă. Gol = nu știm, și atunci nu ghicim.
  account_id: string | null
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
        .select('id, bank, account_id, kind, label, account_ref, limit_amount, balance, balance_date, monthly_payment, due_day, interest, linked, note, set_by')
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

export function linieDeCredit(credite: Credit[]): Credit | undefined {
  return credite.find((c) => c.kind === 'linie_credit')
}

// ---------- cât e tras din linia ING (Extra'ROL) ----------

// Hook-ul strânge datele; alegerea propriu-zisă și de ce arată așa stau în
// `./sumaTrasa`, unde se pot și proba.
export interface SumaTrasa extends AlegereSumaTrasa {
  limita: number | null
  /**
   * Soldul XPCD primit de la ING pe contul liniei. Se arată, dar NU intră în
   * niciun calcul al liniei: el scade deja plăți programate și autorizări de
   * card nedecontate, deci nu spune cât e tras.
   */
  sold: number | null
  /** Limită − trasă. Niciodată din sold. */
  disponibil: number | null
  linie: Credit | undefined
  seIncarca: boolean
}

export function useSumaTrasaING(): SumaTrasa {
  const credite = useCredite()
  const conturi = useAccounts()
  const institutii = useInstitutions()
  // Doar seria asta, nu toate metricile: hook-ul se cheamă și de pe Acasă.
  const metrici = useMetrici(['credit_line_drawn'])

  const seIncarca = credite.isLoading || conturi.isLoading || institutii.isLoading || metrici.isLoading
  const linie = (credite.data ?? []).find((c) => c.bank === 'ING' && c.kind === 'linie_credit')
  const limita = linie?.limit_amount ?? null

  const cont = linie?.account_id
    ? (conturi.data ?? []).find((a) => a.id === linie.account_id)
    : undefined
  const sold = cont?.current_balance ?? null

  const gol: SumaTrasa = {
    valoare: null, sursa: null, zi: null, zile: null, veche: false,
    limita, sold, disponibil: null, linie, seIncarca,
  }
  if (seIncarca || !linie) return gol

  const aleasa = alegeSumaTrasa({
    metric: ultima(metrici.data ?? [], 'credit_line_drawn', null),
    azi: ziua(new Date()),
  })
  return { ...gol, ...aleasa, disponibil: disponibilPeLinie(limita, aleasa.valoare) }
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
  const trasaING = useSumaTrasaING()

  const curente = (conturi.data ?? []).filter(
    (a) => a.currency === 'RON' && !DATORII.includes(a.account_type) && a.include_in_total,
  )

  // Se merge pe CONTURI, nu pe bănci: linia de credit e legată de contul ei.
  let total = 0
  let dedus = false
  let inAsteptare = 0
  for (const cont of curente) {
    const linie = (credite.data ?? []).find(
      (c) => c.kind === 'linie_credit' && c.account_id === cont.id,
    )
    // Pentru linia ING suma trasă vine din metricul agentului. Lipsă, nu se
    // scade nimic: mai bine soldul brut decât o deducere dintr-o cifră ghicită.
    const trasa = linie && linie.id === trasaING.linie?.id ? trasaING.valoare : null
    const f = fonduriCont(cont.current_balance ?? 0, linie, trasa)
    if (f.dedus) dedus = true
    total += f.proprii
    inAsteptare += f.inAsteptare
  }

  return {
    valoare: total,
    dedus,
    // Sumele pe drum la bancă: se arată, nu se scad din total.
    inAsteptare,
    seIncarca: institutii.isLoading || conturi.isLoading || credite.isLoading || trasaING.seIncarca,
  }
}


// `vechimeaSumeiTrase` a dispărut pe 10 dec 2026, odată cu câmpul manual:
// vechimea cifrei o spune acum `useSumaTrasaING`, pentru metricul agentului,
// și pragul e de două zile, nu de o săptămână — linia se mișcă zilnic.
