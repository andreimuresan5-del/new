// POST /api/agent/report
// Pe aici SCRIE agentul CFO în tablou: rularea, raportul, indicatorii, alertele,
// recomandările și rezultatele celor aprobate.
//
// Validarea e oglinda lui `agent/schemas/agent-payload.schema.json` din kit.
// Tabelele sunt cele din migrarea 20261205000001, prefixate `cfo_`.
// Variabile de mediu: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AGENT_TOKEN.

import { z } from 'zod'
import { db, guard, type Req, type Res } from '../_lib/agent'

const light = z.enum(['green', 'yellow', 'red'])
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const Payload = z.object({
  run: z.object({
    kind: z.enum(['daily', 'weekly', 'monthly', 'adhoc']),
    period_start: date,
    period_end: date,
    status: z.enum(['ok', 'partial', 'failed']),
    model: z.string().optional(),
    sources_read: z.array(z.string()).default([]),
    errors: z.array(z.string()).default([]),
    data_gaps: z.array(z.string()).default([]),
  }),
  report: z.object({
    headline: z.string().max(160),
    status_light: light,
    body_md: z.string(),
    kpis: z.record(z.any()).default({}),
  }),
  metrics: z.array(z.object({
    day: date,
    location_id: z.number().int().nullable().default(null),
    metric: z.string(),
    value: z.number(),
    unit: z.enum(['RON', 'pct', 'count', 'days']),
  })).default([]),
  alerts: z.array(z.object({
    dedupe_key: z.string(),
    severity: light,
    type: z.enum([
      'liquidity', 'associate_transfer', 'unusual_payment', 'supplier_overdue',
      'cash_gap', 'fiscal', 'food_cost', 'sales', 'data_quality',
    ]),
    location_id: z.number().int().nullable().default(null),
    title: z.string().max(80),
    message: z.string().max(500),
    amount_ron: z.number().nullable().default(null),
    evidence: z.record(z.any()).default({}),
  })).default([]),
  recommendations: z.array(z.object({
    dedupe_key: z.string(),
    category: z.enum(['stop_loss', 'protect_cash', 'growth']),
    location_id: z.number().int().nullable().default(null),
    title: z.string().max(120),
    rationale: z.string().max(600),
    impact_ron_month: z.number().nullable().default(null),
    impact_note: z.string().optional(),
    effort: z.enum(['mic', 'mediu', 'mare']).optional(),
    risk: z.enum(['mic', 'mediu', 'mare']).optional(),
    owner: z.string().optional(),
    due_date: date.nullable().optional(),
    decision_needed: z.string().max(200),
  })).max(5).default([]),
  outcomes: z.array(z.object({
    recommendation_id: z.string().uuid(),
    outcome: z.string(),
    outcome_ron: z.number().nullable().default(null),
    status: z.enum(['done', 'in_progress', 'expired']).default('done'),
  })).default([]),
})

export default async function handler(req: Req, res: Res) {
  if (!guard(req, res, 'POST')) return

  const raw = typeof req.body === 'string' ? safeJson(req.body) : req.body
  const parsed = Payload.safeParse(raw)
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_payload', issues: parsed.error.issues })
    return
  }
  const p = parsed.data

  // 1. Rularea (audit), inclusiv ce n-a putut citi
  const { data: run, error: runErr } = await db.from('cfo_runs').insert({
    kind: p.run.kind,
    period_start: p.run.period_start,
    period_end: p.run.period_end,
    status: p.run.status,
    model: p.run.model,
    sources_read: p.run.sources_read,
    errors: p.run.errors,
    data_gaps: p.run.data_gaps,
    finished_at: new Date().toISOString(),
  }).select('id').single()
  if (runErr) { res.status(500).json({ error: runErr.message }); return }
  const run_id = run.id as string

  // 2. Raportul — unul singur pe tip și perioadă; rularea nouă îl înlocuiește
  const { error: repErr } = await db.from('cfo_reports').upsert({
    run_id,
    kind: p.run.kind,
    period_start: p.run.period_start,
    period_end: p.run.period_end,
    ...p.report,
  }, { onConflict: 'kind,period_start,period_end' })
  if (repErr) { res.status(500).json({ error: repErr.message }); return }

  // 3. Indicatori
  if (p.metrics.length) {
    const { error } = await db.from('cfo_metrics').upsert(
      p.metrics.map((m) => ({ ...m, source: 'agent', updated_at: new Date().toISOString() })),
      { onConflict: 'day,location_id,metric' },
    )
    if (error) console.error('metrics:', error.message)
  }

  // 4. Alerte — una deja văzută sau rezolvată NU se suprascrie
  if (p.alerts.length) {
    const { error } = await db.from('cfo_alerts').upsert(
      p.alerts.map((a) => ({ ...a, run_id })),
      { onConflict: 'dedupe_key', ignoreDuplicates: true },
    )
    if (error) console.error('alerts:', error.message)
  }

  // 5. Recomandări — una deja decisă nu se re-propune
  if (p.recommendations.length) {
    const { error } = await db.from('cfo_recommendations').upsert(
      p.recommendations.map((r) => ({ ...r, run_id })),
      { onConflict: 'dedupe_key', ignoreDuplicates: true },
    )
    if (error) console.error('recommendations:', error.message)
  }

  // 6. Rezultatele recomandărilor aprobate, la verificarea de la 30 de zile
  for (const o of p.outcomes) {
    await db.from('cfo_recommendations')
      .update({ outcome: o.outcome, outcome_ron: o.outcome_ron, status: o.status })
      .eq('id', o.recommendation_id)
      .in('status', ['approved', 'in_progress'])
  }

  res.status(200).json({ ok: true, run_id })
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s) } catch { return null }
}
