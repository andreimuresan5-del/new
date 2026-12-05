// GET /api/agent/context
// Ce citește agentul CFO înainte de fiecare rulare: regulile confirmate de
// Andrei și Alex, alertele deschise, ce a fost deja decis, ce are de verificat,
// țintele și soldurile din bancă.
//
// Rostul ei: agentul să nu redescopere la fiecare rulare lucruri lămurite, să nu
// re-raporteze ca nou ce e deja deschis, și să nu re-propună ce a fost respins.
//
// Tabelele sunt cele din migrarea 20261205000001, prefixate `cfo_`.
// Variabile de mediu: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AGENT_TOKEN.

import { db, guard, type Req, type Res } from '../_lib/agent'

export default async function handler(req: Req, res: Res) {
  if (!guard(req, res, 'GET')) return

  const today = new Date().toISOString().slice(0, 10)
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString()

  const [rules, openAlerts, recs, toReview, decisions, targets, banci] = await Promise.all([
    db.from('cfo_context')
      .select('key, value, added_by, created_at').eq('active', true),
    db.from('cfo_alerts')
      .select('dedupe_key, severity, type, title, status, created_at')
      .in('status', ['new', 'seen']).order('created_at', { ascending: false }).limit(50),
    db.from('cfo_recommendations')
      .select('id, dedupe_key, title, status, decision_note, decided_by, decided_at')
      .gte('created_at', since).order('created_at', { ascending: false }),
    db.from('cfo_recommendations')
      .select('id, title, rationale, impact_ron_month, decided_at, review_on')
      .in('status', ['approved', 'in_progress']).lte('review_on', today),
    db.from('cfo_decisions')
      .select('decided_by, decision, note, created_at, recommendation_id, alert_id')
      .gte('created_at', since).order('created_at', { ascending: false }),
    db.from('cfo_targets').select('*').lte('period_start', today).gte('period_end', today),
    db.from('bank_accounts')
      .select('name, currency, account_type, current_balance, include_in_total, is_manual, updated_at'),
  ])

  res.status(200).json({
    today,
    rules: rules.data ?? [],                  // au prioritate față de ce deduce agentul
    open_alerts: openAlerts.data ?? [],       // nu le re-raporta ca noi
    recent_recommendations: recs.data ?? [],  // nu re-propune ce a fost respins
    due_for_review: toReview.data ?? [],      // completează outcomes[] pentru acestea
    recent_decisions: decisions.data ?? [],
    current_targets: targets.data ?? [],
    bank_accounts: banci.data ?? [],
  })
}
