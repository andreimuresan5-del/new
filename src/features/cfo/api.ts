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

export interface Report {
  id: string
  kind: 'daily' | 'weekly' | 'monthly' | 'adhoc'
  period_start: string
  period_end: string
  headline: string
  status_light: Severity
  body_md: string
  kpis: Record<string, unknown>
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
        .select('id, kind, period_start, period_end, headline, status_light, body_md, kpis, created_at')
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
        .select('id, kind, period_start, period_end, headline, status_light, body_md, kpis, created_at')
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
