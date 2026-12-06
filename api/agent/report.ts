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
// `weeks` pentru acoperirea cu bani: se citește direct, fără împărțire în cap.
const unit = z.enum(['RON', 'pct', 'count', 'days', 'weeks'])

// Casetele raportului. Limitele nu sunt capricii: `title` peste 30 de caractere
// rupe caseta pe telefon, iar un `verdict` de două fraze nu se mai citește
// dintr-o privire — și atunci caseta nu-și mai face treaba.
// În ce tab se duce caseta. Opțional: rapoartele trimise fără el merg mai
// departe, iar tabul se deduce din `id`. Trimis, bate deducerea — agentul știe
// despre ce a scris mai bine decât un șablon de nume.
const tab = z.enum(['vanzari', 'meniul-zilei', 'stocuri', 'banci', 'furnizori', 'raport'])

const Caseta = z.object({
  id: z.string().min(1).max(60),
  tab: tab.optional(),
  title: z.string().min(1).max(30),
  value: z.number(),
  unit,
  delta_abs: z.number().nullable().optional(),
  delta_pct: z.number().nullable().optional(),
  delta_label: z.string().max(40).optional(),
  light,
  verdict: z.string().max(60),
  location_id: z.number().int().nullable().default(null),
  details_md: z.string().max(4000).optional(),
})

const Intrebare = z.object({
  id: z.string().min(1).max(60),
  question: z.string().min(1).max(120),
  impact_ron: z.number().nullable().optional(),
  card_id: z.string().max(60).optional(),
})

const MiscareTrezorerie = z.object({
  // Cheia vine de la agent și e stabilă: retrimiterea corectează rândul, nu
  // adaugă unul nou. O cheie care conține ora rulării ar dubla tot registrul.
  entry_key: z.string().min(1).max(120),
  day: date,
  // Ora lipsește des (o postare pe WhatsApp fără oră). Nu o inventăm.
  time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  location_id: z.union([z.literal(1), z.literal(2)]),
  register: z.enum(['casa', 'avansuri']),
  type: z.enum([
    'incasare_vanzari', 'incasare_avans', 'plata_cu_document',
    'plata_neverificata', 'depunere_banca', 'corectie',
  ]),
  // Semnul e singurul care spune direcția: + intrare, − ieșire.
  amount: z.number().refine((v) => v !== 0, 'suma nu poate fi 0'),
  description: z.string().max(400).nullable().optional(),
  has_document: z.boolean().default(false),
  evidence_url: z.string().url().max(1000).nullable().optional(),
  source: z.enum(['symbai', 'whatsapp']),
  posted_by: z.string().max(60).nullable().optional(),
  status: z.enum(['verificat', 'de_lamurit']).default('verificat'),
  note: z.string().max(400).nullable().optional(),
})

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
  // Opțional: agentul de break-even rulează zilnic și trimite doar metrici.
  // Până acum trebuia să inventeze un raport gol ca să le poată scrie, iar
  // rapoartele alea goale umpleau lista din Rapoarte.
  report: z.object({
    // 80, nu 160: titlul se citește pe telefon, pe un rând, înaintea oricărei
    // cifre. Dacă nu încape într-un mesaj, nu e o concluzie.
    headline: z.string().min(1).max(80),
    status_light: light,
    body_md: z.string(),
    kpis: z.record(z.any()).default({}),
    // Limitele nu mai resping raportul: ce trece peste se TAIE, iar răspunsul
    // spune câte au căzut. O limită depășită respingea tot raportul cu 400 —
    // și cu el metricii, alertele și planul, care erau în regulă. Mai bine 60
    // de casete din 61 decât niciuna. Plafonul de aici rămâne ca să nu intre
    // un payload absurd în memorie.
    cards: z.array(Caseta).max(500).default([]),
    decisions: z.array(Intrebare).max(200).default([]),
  })
    .superRefine((r, ctx) => {
      const vazute = new Set<string>()
      r.cards.forEach((c, i) => {
        if (vazute.has(c.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['cards', i, 'id'],
            message: `id-ul casetei „${c.id}" apare de două ori; trebuie unic în raport`,
          })
        }
        vazute.add(c.id)
      })
      const idIntrebari = new Set<string>()
      r.decisions.forEach((d, i) => {
        if (idIntrebari.has(d.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['decisions', i, 'id'],
            message: `id-ul întrebării „${d.id}" apare de două ori; trebuie unic în raport`,
          })
        }
        idIntrebari.add(d.id)
        // O întrebare legată de o casetă care nu există ar apărea în pagină
        // fără cifra pe care se sprijină.
        if (d.card_id && !vazute.has(d.card_id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['decisions', i, 'card_id'],
            message: `card_id „${d.card_id}" nu e id-ul niciunei casete din raport`,
          })
        }
      })
    })
    .optional(),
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
  })).max(200).default([]),
  treasury_entries: z.array(MiscareTrezorerie).max(500).default([]),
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
    // Agentul nu citește `issues` de zod. Îi spunem pe câmp ce e greșit, ca să
    // poată corecta singur la reîncercare, nu doar să marcheze raportul picat.
    const probleme = parsed.error.issues.map((i) => ({
      camp: i.path.join('.') || '(rădăcină)',
      problema: i.message,
    }))
    res.status(400).json({
      error: 'invalid_payload',
      message: probleme.map((p) => `${p.camp}: ${p.problema}`).join('; '),
      fields: probleme,
    })
    return
  }
  const p = parsed.data

  // Câte încap. Ce trece peste se taie de la coadă — agentul pune primele
  // cifrele care contează cel mai mult, deci coada e partea de care se poate
  // renunța. Ce s-a tăiat se scrie în răspuns, ca să nu dispară în tăcere.
  const LIMITE = { cards: 60, decisions: 10, recommendations: 10 } as const
  const taiate = {
    cards: Math.max((p.report?.cards.length ?? 0) - LIMITE.cards, 0),
    decisions: Math.max((p.report?.decisions.length ?? 0) - LIMITE.decisions, 0),
    recommendations: Math.max(p.recommendations.length - LIMITE.recommendations, 0),
  }
  if (p.report) {
    p.report.cards = p.report.cards.slice(0, LIMITE.cards)
    p.report.decisions = p.report.decisions.slice(0, LIMITE.decisions)
  }
  p.recommendations = p.recommendations.slice(0, LIMITE.recommendations)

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

  // 2. Raportul — unul singur pe tip și perioadă; rularea nouă îl înlocuiește.
  // Fără `report`, rularea scrie doar metricii: nu mai e nevoie de un raport
  // gol ca să se poată trimite o cifră.
  if (p.report) {
    const { error: repErr } = await db.from('cfo_reports').upsert({
      run_id,
      kind: p.run.kind,
      period_start: p.run.period_start,
      period_end: p.run.period_end,
      ...p.report,
    }, { onConflict: 'kind,period_start,period_end' })
    if (repErr) { res.status(500).json({ error: repErr.message }); return }
  }

  // 3. Indicatori
  //
  // Se scriu într-un singur pachet, dar dacă pachetul pică NU ne oprim aici:
  // încercăm rând cu rând, ca să aflăm exact care rând e de vină, și punem
  // rezultatul în răspuns. Înainte, eroarea se scria doar în consolă și
  // răspunsul era tot 200 — agentul credea că a salvat, baza rămânea goală,
  // și nimeni n-avea de unde ști. O dată a fost de ajuns.
  const metriciRespinse: { metric: string; day: string; motiv: string }[] = []
  let metriciScrise = 0

  if (p.metrics.length) {
    const randuri = p.metrics.map((m) => ({ ...m, source: 'agent', updated_at: new Date().toISOString() }))
    const { error } = await db.from('cfo_metrics').upsert(randuri, { onConflict: 'day,location_id,metric' })
    if (!error) {
      metriciScrise = randuri.length
    } else {
      for (const r of randuri) {
        const { error: e1 } = await db.from('cfo_metrics').upsert([r], { onConflict: 'day,location_id,metric' })
        if (e1) metriciRespinse.push({ metric: r.metric, day: r.day, motiv: e1.message })
        else metriciScrise += 1
      }
    }
  }

  // 3b. Mișcările de casă și de avansuri.
  //
  // Aceeași regulă ca la indicatori: pachetul întreg, iar dacă pică, rând cu
  // rând, ca să se afle care e de vină. Un registru la care lipsesc rânduri
  // fără să spună nimeni e mai rău decât un registru gol.
  const trezorerieRespinse: { entry_key: string; motiv: string }[] = []
  let trezorerieScrise = 0

  if (p.treasury_entries.length) {
    const randuri = p.treasury_entries.map((e) => ({
      ...e, run_id, updated_at: new Date().toISOString(),
    }))
    const { error } = await db.from('cfo_treasury_entries').upsert(randuri, { onConflict: 'entry_key' })
    if (!error) {
      trezorerieScrise = randuri.length
    } else {
      for (const r of randuri) {
        const { error: e1 } = await db.from('cfo_treasury_entries').upsert([r], { onConflict: 'entry_key' })
        if (e1) trezorerieRespinse.push({ entry_key: r.entry_key, motiv: e1.message })
        else trezorerieScrise += 1
      }
    }
  }

  // 4. Alerte — una deja văzută sau rezolvată NU se suprascrie
  const probleme: string[] = []
  if (p.alerts.length) {
    const { error } = await db.from('cfo_alerts').upsert(
      p.alerts.map((a) => ({ ...a, run_id })),
      { onConflict: 'dedupe_key', ignoreDuplicates: true },
    )
    if (error) probleme.push(`alerts: ${error.message}`)
  }

  // 5. Recomandări — una deja decisă nu se re-propune
  if (p.recommendations.length) {
    const { error } = await db.from('cfo_recommendations').upsert(
      p.recommendations.map((r) => ({ ...r, run_id })),
      { onConflict: 'dedupe_key', ignoreDuplicates: true },
    )
    if (error) probleme.push(`recommendations: ${error.message}`)
  }

  // 6. Rezultatele recomandărilor aprobate, la verificarea de la 30 de zile
  for (const o of p.outcomes) {
    await db.from('cfo_recommendations')
      .update({ outcome: o.outcome, outcome_ron: o.outcome_ron, status: o.status })
      .eq('id', o.recommendation_id)
      .in('status', ['approved', 'in_progress'])
  }

  // Tăierea ajunge și în `warnings`, nu doar în `saved`: acolo se uită
  // agentul când ceva n-a mers, iar o casetă lipsă fără niciun semn e exact
  // felul de pierdere care trece neobservată o săptămână.
  for (const [ce, n] of Object.entries(taiate)) {
    if (n > 0) probleme.push(`${ce}: ${n} tăiate peste limita de ${LIMITE[ce as keyof typeof LIMITE]}`)
  }

  // Răspunsul spune CE s-a salvat, nu doar că a mers. Agentul își poate
  // verifica singur rularea, fără să ne întrebe pe noi ce e în bază.
  res.status(200).json({
    ok: true,
    run_id,
    saved: {
      report: p.report ? 1 : 0,
      cards: p.report?.cards.length ?? 0,
      decisions: p.report?.decisions.length ?? 0,
      metrics: metriciScrise,
      metrics_rejected: metriciRespinse,
      treasury_entries: trezorerieScrise,
      treasury_entries_rejected: trezorerieRespinse,
      alerts: p.alerts.length,
      recommendations: p.recommendations.length,
      outcomes: p.outcomes.length,
      // Ce n-a încăput. Zero peste tot înseamnă că a intrat tot.
      truncated: taiate,
    },
    ...(probleme.length ? { warnings: probleme } : {}),
  })
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s) } catch { return null }
}
