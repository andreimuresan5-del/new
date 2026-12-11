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

import { alegeSumaTrasa, disponibilPeLinie, fonduriCont } from '../_lib/sumaTrasa'
import { db, guard, type Req, type Res } from '../_lib/agent'

const TIMEZONE = 'Europe/Bucharest'

function ziLocala(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
}

function ziuaDinainte(zi: string): string {
  const d = new Date(`${zi}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

function mascheaza(iban: string | null): string | null {
  if (!iban) return null
  const curat = iban.replace(/\s/g, '')
  if (curat.length < 6) return '···'
  return `${curat.slice(0, 2)}···${curat.slice(-4)}`
}

export default async function handler(req: Req, res: Res) {
  if (!guard(req, res, 'GET')) return

  const today = new Date().toISOString().slice(0, 10)
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString()

  const [rules, openAlerts, recs, toReview, decisions, targets, conturi] = await Promise.all([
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
      // `question_id` leagă răspunsul de întrebarea din raport (cfo_reports.decisions),
      // ca agentul să știe la ce i s-a răspuns da sau nu.
      .select('decided_by, decision, note, created_at, recommendation_id, alert_id, report_id, question_id, question, impact_ron')
      .gte('created_at', since).order('created_at', { ascending: false }),
    db.from('cfo_targets').select('*').lte('period_start', today).gte('period_end', today),
    db.from('bank_accounts')
      .select('id, institution_id, name, iban, currency, account_type, current_balance, balance_type, include_in_total, is_manual, updated_at'),
  ])

  // Liniile de credit. ING trimite un singur sold („Expected balance") care
  // INCLUDE linia netrasă: fără ele, 405k de credit neatins ar arăta ca bani ai
  // firmei. Agentul primește cifrele gata scăzute, ca să nu le calculeze singur
  // și să nu le calculeze altfel decât aplicația.
  const { data: liniiCredit } = await db
    .from('cfo_credits')
    .select('bank, account_id, limit_amount, balance, balance_date')
    .eq('kind', 'linie_credit')

  // Suma trasă din linia ING nu mai e scrisă de om: din 10.12.2026 vine din
  // metricul pe care agentul însuși îl trimite dimineața, iar când acela
  // lipsește, se deduce din soldul băncii. Vezi `api/_lib/sumaTrasa.ts`.
  const { data: metricTras } = await db
    .from('cfo_metrics')
    .select('day, value')
    .eq('metric', 'credit_line_drawn')
    .is('location_id', null)
    .order('day', { ascending: false })
    .limit(1)
  const trasMetric = metricTras?.[0]
    ? { zi: String(metricTras[0].day), valoare: Number(metricTras[0].value) }
    : null

  // Până când sunt sigur complete tranzacțiile fiecărui cont. Agentul are nevoie
  // de asta ca să știe dacă o zi liniștită a fost chiar liniștită.
  const { data: institutii } = await db
    .from('bank_institutions').select('id, name, status, last_synced_at')
  const bancaDupaId = new Map((institutii ?? []).map((b) => [b.id, b]))

  // Linia se scade din CONTUL EI, nu din „contul cu soldul cel mai mare".
  // Regula veche nimerea corect la ING doar fiindcă al doilea cont stă pe zero;
  // în ziua în care ar intra bani pe POS, linia s-ar scădea din contul greșit și
  // fondurile proprii ar ieși greșite fără ca nimeni să vadă de ce.
  let own_funds_total = 0
  // Sumele pe drum la bancă, raportate separat. NU se scad din own_funds_total.
  let pending_total = 0

  const bank_accounts = (conturi.data ?? []).map((c) => {
    const b = bancaDupaId.get(c.institution_id)
    const linie = (liniiCredit ?? []).find((l) => l.account_id === c.id)
    const limita = linie?.limit_amount == null ? null : Number(linie.limit_amount)

    // La ING suma trasă vine din metric; la o altă linie rămâne cifra scrisă de om.
    const aleasa = linie?.bank === 'ING'
      ? alegeSumaTrasa(trasMetric)
      : {
        valoare: linie?.balance == null ? null : Number(linie.balance),
        sursa: null as 'metric' | null,
        zi: linie?.balance_date ?? null,
      }
    const trasa = aleasa.valoare
    const f = fonduriCont(Number(c.current_balance ?? 0), limita, trasa)
    if (c.include_in_total) {
      own_funds_total += f.proprii
      pending_total += f.inAsteptare
    }

    return {
      bank: b?.name ?? null,
      name: c.name,
      account: mascheaza(c.iban),
      currency: c.currency,
      account_type: c.account_type,
      current_balance: c.current_balance,
      // Tipul soldului primit de la bancă. XPCD la ING = „Expected balance",
      // care include linia de credit netrasă.
      balance_type: c.balance_type ?? null,
      // Banii PROPRII: soldul minus linia netrasă, dar NICIODATĂ negativ.
      // Asta se compară cu facturile.
      own_funds: f.proprii,
      // Cât lipsește din sold față de linia netrasă: plăți programate și
      // autorizări de card pe care banca le-a scăzut deja din `current_balance`,
      // dar care n-au plecat încă. Nu e o gaură în banii firmei și nu se scade
      // din own_funds; se raportează ca atare.
      pending_at_bank: f.inAsteptare,
      credit_line_limit: limita,
      credit_line_drawn: trasa,
      // Cât a mai rămas de tras: limită − trasă. Niciodată din sold.
      credit_line_available: disponibilPeLinie(limita, trasa),
      // Ziua pe care o acoperă suma trasă.
      credit_line_drawn_at: aleasa.zi,
      // `metric` = cifra ta; null = n-avem cifra, deci suma trasă e necunoscută.
      credit_line_drawn_source: aleasa.sursa,
      include_in_total: c.include_in_total,
      is_manual: c.is_manual,
      updated_at: c.updated_at,
      // Ziua în care a rulat sincronizarea nu e completă: pot veni tranzacții
      // până la miezul nopții.
      complete_through: c.is_manual
        ? null
        : b?.last_synced_at
          ? ziuaDinainte(ziLocala(new Date(b.last_synced_at)))
          : null,
    }
  })

  // Beneficiari cunoscuți. Agentul îi folosește ca să vadă ce e într-adevăr nou:
  // o plată mare către cineva nou e altceva decât aceeași plată către furnizorul
  // de fiecare lună.
  //
  // Regula era „tranzacții mai vechi de 60 de zile". Nu merge: extrasul ING
  // începe la 30 septembrie și NICIO tranzacție mai veche de 60 de zile n-are
  // contraparte, deci lista ieșea goală — iar orice plată apărea ca „beneficiar
  // nou". Acum e cunoscut cine a mai apărut cel puțin de două ori SAU a apărut
  // prima dată acum mai bine de două săptămâni. Agentul primește și de câte ori
  // și de când, ca să judece el, nu să creadă o etichetă.
  const prag = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
  const { data: platile } = await db
    .from('bank_transactions')
    .select('counterparty, counterparty_iban, booking_date')
    .not('counterparty', 'is', null)
    .order('booking_date', { ascending: true })
    .limit(10000)

  const adunate = new Map<string, { name: string; iban: string | null; times: number; first_seen: string; last_seen: string }>()
  for (const t of platile ?? []) {
    const cheie = `${t.counterparty}|${t.counterparty_iban ?? ''}`
    const x = adunate.get(cheie)
    if (x) { x.times += 1; x.last_seen = t.booking_date }
    else adunate.set(cheie, {
      name: t.counterparty, iban: mascheaza(t.counterparty_iban),
      times: 1, first_seen: t.booking_date, last_seen: t.booking_date,
    })
  }
  const known_payees = [...adunate.values()]
    .filter((p) => p.times >= 2 || p.first_seen < prag)
    .sort((a, b) => b.times - a.times)

  res.status(200).json({
    today,
    rules: rules.data ?? [],                  // au prioritate față de ce deduce agentul
    open_alerts: openAlerts.data ?? [],       // nu le re-raporta ca noi
    recent_recommendations: recs.data ?? [],  // nu re-propune ce a fost respins
    due_for_review: toReview.data ?? [],      // completează outcomes[] pentru acestea
    recent_decisions: decisions.data ?? [],
    current_targets: targets.data ?? [],
    bank_accounts,
    // Suma fondurilor proprii, ca agentul să n-o calculeze singur și altfel.
    own_funds_total,
    // Sume pe drum la bănci; raportate separat, nu scăzute din own_funds_total.
    pending_at_bank_total: pending_total,
    known_payees,
  })
}
