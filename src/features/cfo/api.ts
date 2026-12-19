import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export type Severity = 'green' | 'yellow' | 'red'
export type AlertStatus = 'new' | 'seen' | 'resolved' | 'dismissed'
export type RecStatus = 'proposed' | 'approved' | 'rejected' | 'in_progress' | 'done' | 'expired'

export interface Alert {
  id: string
  dedupe_key: string
  severity: Severity
  type: string
  location_id: number | null
  title: string
  message: string
  amount_ron: number | null
  status: AlertStatus
  created_at: string
  acknowledged_by: string | null
  resolution_note: string | null
}

export interface Recommendation {
  id: string
  category: 'stop_loss' | 'protect_cash' | 'growth'
  location_id: number | null
  title: string
  rationale: string
  impact_ron_month: number | null
  impact_note: string | null
  effort: string | null
  risk: string | null
  owner: string | null
  due_date: string | null
  decision_needed: string
  status: RecStatus
  decided_by: string | null
  decided_at: string | null
  decision_note: string | null
  outcome: string | null
  outcome_ron: number | null
  created_at: string
}

export type Unitate = 'RON' | 'pct' | 'count' | 'days'

// O casetă din raport: o cifră, cât s-a schimbat și ce înseamnă. `details_md`
// se deschide la clic — nu se arată din start, altfel grila redevine un raport.
// Tipul stă în `catalog.ts`, ca să poată fi citit și din `api/` (vezi acolo).
export type { TabCaseta } from './catalog'
import type { TabCaseta } from './catalog'

export interface Caseta {
  id: string
  // Trimis de agent; lipsă, tabul se deduce din `id`.
  tab?: TabCaseta
  title: string
  value: number
  unit: Unitate
  delta_abs?: number | null
  delta_pct?: number | null
  delta_label?: string
  light: Severity
  verdict: string
  location_id?: number | null
  details_md?: string
}

export interface Intrebare {
  id: string
  question: string
  impact_ron?: number | null
  card_id?: string
}

export interface Report {
  id: string
  kind: 'daily' | 'weekly' | 'monthly' | 'adhoc'
  period_start: string
  period_end: string
  headline: string
  status_light: Severity
  body_md: string
  kpis: Record<string, unknown>
  cards: Caseta[]
  decisions: Intrebare[]
  created_at: string
}

export interface ContextRule {
  key: string
  value: string
  added_by: string
  active: boolean
  created_at: string
}

export const LOCATII: Record<number, string> = { 1: 'Astur', 2: 'Drunken Rat' }

export function useAlerts(doarDeschise = false) {
  return useQuery({
    queryKey: ['cfo_alerts', doarDeschise],
    queryFn: async () => {
      let q = supabase
        .from('cfo_alerts')
        .select('id, dedupe_key, severity, type, location_id, title, message, amount_ron, status, created_at, acknowledged_by, resolution_note')
        .order('created_at', { ascending: false })
      if (doarDeschise) q = q.in('status', ['new', 'seen'])
      const { data, error } = await q.limit(100)
      if (error) throw error
      return data as Alert[]
    },
  })
}

export function useRecommendations() {
  return useQuery({
    queryKey: ['cfo_recommendations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_recommendations')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      // `numeric` vine ca text; adunat ca atare, impactul total iese NaN.
      return (data ?? []).map((r) => ({
        ...r,
        impact_ron_month: r.impact_ron_month == null ? null : Number(r.impact_ron_month),
      })) as Recommendation[]
    },
  })
}

export function useReports(kind?: Report['kind']) {
  return useQuery({
    queryKey: ['cfo_reports', kind ?? 'toate'],
    queryFn: async () => {
      let q = supabase
        .from('cfo_reports')
        .select('id, kind, period_start, period_end, headline, status_light, body_md, kpis, cards, decisions, created_at')
        .order('period_end', { ascending: false })
      if (kind) q = q.eq('kind', kind)
      const { data, error } = await q.limit(60)
      if (error) throw error
      return data as Report[]
    },
  })
}

export function useLatestDaily() {
  return useQuery({
    queryKey: ['cfo_reports', 'ultimul_zilnic'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_reports')
        .select('id, kind, period_start, period_end, headline, status_light, body_md, kpis, cards, decisions, created_at')
        .eq('kind', 'daily')
        .order('period_end', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data as Report | null
    },
  })
}

export function useContextRules() {
  return useQuery({
    queryKey: ['cfo_context'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_context')
        .select('key, value, added_by, active, created_at')
        .order('created_at')
      if (error) throw error
      return data as ContextRule[]
    },
  })
}

// Răspunsurile la întrebările din raport (butoanele Da / Nu).
export interface RaspunsIntrebare {
  question_id: string
  decision: 'approved' | 'rejected'
  decided_by: string
  created_at: string
}

export function useRaspunsuri(reportId: string | null | undefined) {
  return useQuery({
    queryKey: ['cfo_decisions', 'raport', reportId],
    enabled: !!reportId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_decisions')
        .select('question_id, decision, decided_by, created_at')
        .eq('report_id', reportId!)
        .not('question_id', 'is', null)
      if (error) throw error
      return data as RaspunsIntrebare[]
    },
  })
}

export function useRaspundeLaIntrebare() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const cine = (profile?.name ?? 'necunoscut').toLowerCase()

  return useMutation({
    mutationFn: async (input: {
      reportId: string
      intrebare: Intrebare
      raspuns: 'approved' | 'rejected'
    }) => {
      // Upsert, nu insert: dacă se răzgândesc, se schimbă răspunsul. Două
      // decizii contrare pe aceeași întrebare ar minți agentul la /context.
      //
      // `onConflict` cere un index unic NEPARȚIAL pe (report_id, question_id).
      // Până pe 19 dec 2026 indexul era parțial (`where question_id is not
      // null`), Postgres nu-l putea deduce, și fiecare apăsare cădea cu 42P10.
      // Vezi migrarea 20261219000001.
      //
      // `.select()` la coadă: fără el nu se vede ce s-a scris, iar un upsert
      // care n-a atins niciun rând ar trece drept reușit.
      const { data, error } = await supabase.from('cfo_decisions').upsert({
        report_id: input.reportId,
        question_id: input.intrebare.id,
        question: input.intrebare.question,
        impact_ron: input.intrebare.impact_ron ?? null,
        decided_by: cine,
        decision: input.raspuns,
      }, { onConflict: 'report_id,question_id' })
        .select('question_id, decision, decided_by, created_at')
      if (error) throw error
      if (!data?.length) {
        // RLS care lasă scrierea dar nu și cititul ar da exact asta. Mai bine o
        // eroare pe ecran decât un buton care pare salvat și nu e.
        throw new Error('Scrierea n-a întors niciun rând — răspunsul nu s-a salvat.')
      }
      return data[0] as RaspunsIntrebare
    },
    onSuccess: () => {
      // Tot prefixul, nu doar raportul: istoricul din Decizii și numărul de pe
      // „Decizii" din bara de jos citesc alte chei din aceeași familie.
      void queryClient.invalidateQueries({ queryKey: ['cfo_decisions'] })
    },
  })
}

// Fiecare decizie trece și prin registru: cine, ce, când, de ce.
function useDecide() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const cine = (profile?.name ?? 'necunoscut').toLowerCase()

  return {
    cine,
    queryClient,
    async logDecision(input: {
      recommendationId?: string
      alertId?: string
      decision: string
      note?: string | null
    }) {
      await supabase.from('cfo_decisions').insert({
        recommendation_id: input.recommendationId ?? null,
        alert_id: input.alertId ?? null,
        decided_by: cine,
        decision: input.decision,
        note: input.note ?? null,
      })
    },
  }
}

export function useSetAlertStatus() {
  const { cine, queryClient, logDecision } = useDecide()
  return useMutation({
    mutationFn: async (input: { id: string; status: AlertStatus; note?: string }) => {
      const { error } = await supabase
        .from('cfo_alerts')
        .update({
          status: input.status,
          acknowledged_by: cine,
          acknowledged_at: new Date().toISOString(),
          resolution_note: input.note ?? null,
        })
        .eq('id', input.id)
      if (error) throw error
      await logDecision({ alertId: input.id, decision: input.status, note: input.note })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cfo_alerts'] }),
  })
}

export function useDecideRecommendation() {
  const { cine, queryClient, logDecision } = useDecide()
  return useMutation({
    mutationFn: async (input: {
      id: string
      status: Extract<RecStatus, 'approved' | 'rejected' | 'proposed'>
      note?: string
    }) => {
      const { error } = await supabase
        .from('cfo_recommendations')
        .update({
          status: input.status,
          decided_by: cine,
          decided_at: new Date().toISOString(),
          decision_note: input.note ?? null,
        })
        .eq('id', input.id)
      if (error) throw error
      await logDecision({
        recommendationId: input.id,
        decision: input.status === 'proposed' ? 'postponed' : input.status,
        note: input.note,
      })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cfo_recommendations'] }),
  })
}

export function useSaveRule() {
  const queryClient = useQueryClient()
  const { profile } = useAuth()
  return useMutation({
    mutationFn: async (input: { key: string; value: string; active?: boolean }) => {
      const { error } = await supabase.from('cfo_context').upsert({
        key: input.key,
        value: input.value,
        active: input.active ?? true,
        added_by: (profile?.name ?? 'necunoscut').toLowerCase(),
      }, { onConflict: 'key' })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cfo_context'] }),
  })
}

// Registrul deciziilor: cine, ce, când. Se vede în tabul Decizii, ca istoric.
export interface Decizie {
  id: string
  recommendation_id: string | null
  alert_id: string | null
  report_id: string | null
  question: string | null
  question_id: string | null
  impact_ron: number | null
  decided_by: string
  decision: string
  note: string | null
  created_at: string
}

export function useDecizii(limita = 100) {
  return useQuery({
    queryKey: ['cfo_decisions', 'istoric', limita],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_decisions')
        .select('id, recommendation_id, alert_id, report_id, question, question_id, impact_ron, decided_by, decision, note, created_at')
        .order('created_at', { ascending: false })
        .limit(limita)
      if (error) throw error
      return (data ?? []).map((d) => ({
        ...d,
        impact_ron: d.impact_ron == null ? null : Number(d.impact_ron),
      })) as Decizie[]
    },
  })
}

export function useReport(id: string | undefined) {
  return useQuery({
    queryKey: ['cfo_reports', 'unul', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cfo_reports')
        .select('id, kind, period_start, period_end, headline, status_light, body_md, kpis, cards, decisions, created_at')
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      return data as Report | null
    },
  })
}
