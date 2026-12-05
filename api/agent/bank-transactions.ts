// GET /api/agent/bank-transactions
//
// Tranzacțiile bancare ale firmei, pentru agentul CFO. Doar citire: nu cheamă
// banca, nu clasifică nimic în baza de date, nu scrie nimic. Citește ce a adus
// sincronizarea zilnică.
//
// Parametri:
//   date=YYYY-MM-DD                     o zi
//   from=YYYY-MM-DD&to=YYYY-MM-DD       interval inclusiv, maximum 31 de zile
//   account=4983                        ultimele 4 cifre ale IBAN-ului
//   limit=500 (max 1000), cursor=...    paginare
//   include_pending=true                adaugă și tranzacțiile neînregistrate
//
// Zilele sunt cele de înregistrare la bancă (booking date). Nu e nevoie de
// conversie de fus: banca trimite o dată calendaristică, nu un moment.
//
// Variabile de mediu: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AGENT_TOKEN.

import { db, guard, type Req, type Res } from '../_lib/agent'

const ZI = /^\d{4}-\d{2}-\d{2}$/
const TIMEZONE = 'Europe/Bucharest'
const MAX_ZILE = 31

type Rand = Record<string, any>

function q(req: Req, name: string): string | undefined {
  // Vercel pune query-ul pe req.query; îl citim defensiv, ca să nu depindem de el.
  const anyReq = req as unknown as { query?: Record<string, string | string[]>; url?: string }
  const v = anyReq.query?.[name]
  if (v != null) return Array.isArray(v) ? v[0] : v
  if (anyReq.url) {
    const u = new URL(anyReq.url, 'http://x')
    return u.searchParams.get(name) ?? undefined
  }
  return undefined
}

function ziLocala(d: Date): string {
  // Ziua calendaristică la Timișoara, nu la UTC. La 01:30 noaptea, UTC e încă
  // în ziua precedentă, iar `complete_through` ar ieși cu o zi în urmă.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
}

function cuOZiInUrma(zi: string): string {
  const d = new Date(`${zi}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

function zileIntre(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`)
  const b = Date.parse(`${to}T00:00:00Z`)
  return Math.round((b - a) / 86_400_000) + 1
}

function mascheaza(iban: string | null): string | null {
  if (!iban) return null
  const curat = iban.replace(/\s/g, '')
  if (curat.length < 6) return '···'
  return `${curat.slice(0, 2)}···${curat.slice(-4)}`
}

function ultimele4(iban: string | null): string | null {
  if (!iban) return null
  const curat = iban.replace(/\s/g, '')
  return curat.length >= 4 ? curat.slice(-4) : null
}

// Felul plății, dedus din eticheta proprie a băncii. Regulile de mai jos sunt
// scrise pe etichetele reale pe care le trimite ING, numărate pe 393 de
// tranzacții din 5 dec 2026:
//   POS purchase 207 · Amount debited from credit line 89 · Transfer ING
//   Business 33 · Service Fee 19 · Incoming funds 16 · Extra'ROL repayment 9 ·
//   Unauthorised negative balance set-off 8 · Cash Deposit 5 · Interest
//   adjustment 3 · Card Transaction Hold 1 · Credit Repayment 1
//
// E o deducție, nu un câmp primit gata făcut — de-aceea se face la citire, pe
// datele brute păstrate, și se poate corecta fără să re-importăm istoricul.
// Eticheta originală pleacă și ea spre agent, în `bank_label`.
function felul(t: Rand, numeCont: string): string {
  const cod = String(t.bank_code ?? '').toLowerCase()
  const text = `${t.description ?? ''}`.toLowerCase()

  // Bani mutați între conturile firmei. Se verifică primul: ING le trimite cu
  // aceeași etichetă ca linia de credit („Unauthorised negative balance
  // set-off"), iar agentul ignoră linia de credit — un transfer intern pus
  // acolo ar dispărea din vedere fără ca nimeni să observe.
  if (t.is_internal) return 'internal_transfer'

  // Linia de credit Extra'ROL: trageri și rambursări zilnice. Agentul trebuie să
  // le poată scoate, altfel rambursările arată ca niște cheltuieli uriașe.
  if (/extra.?rol|credit line|credit repayment|negative balance set-off|interest adjustment/.test(cod)) {
    return 'credit_line'
  }

  // Mișcările contului de POS sunt decontări, nu plăți către cineva.
  if (/\bpos\b/.test(numeCont.toLowerCase()) && !/purchase/.test(cod)) return 'pos_settlement'

  if (/fee|comision|charge/.test(cod)) return 'fee'
  if (/pos purchase|card/.test(cod)) return 'card'
  if (/cash|atm|deposit|numerar/.test(cod)) return 'cash'
  if (/transfer|incoming funds|outgoing/.test(cod)) return 'transfer'

  if (/extra.?rol|linie de credit/.test(text)) return 'credit_line'
  if (t.counterparty_iban) return 'transfer'
  return 'other'
}

export default async function handler(req: Req, res: Res) {
  if (!guard(req, res, 'GET')) return

  // ---------- perioada ----------
  const date = q(req, 'date')
  let from = q(req, 'from')
  let to = q(req, 'to')

  if (date) {
    if (!ZI.test(date)) {
      res.status(400).json({ ok: false, error: 'bad_request', message: '`date` trebuie să fie YYYY-MM-DD.' })
      return
    }
    from = to = date
  } else if (from || to) {
    if (!from || !to || !ZI.test(from) || !ZI.test(to)) {
      res.status(400).json({ ok: false, error: 'bad_request', message: '`from` și `to` sunt amândouă obligatorii, în format YYYY-MM-DD.' })
      return
    }
    if (from > to) {
      res.status(400).json({ ok: false, error: 'bad_request', message: '`from` e după `to`.' })
      return
    }
    if (zileIntre(from, to) > MAX_ZILE) {
      res.status(400).json({ ok: false, error: 'bad_request', message: `Intervalul are ${zileIntre(from, to)} zile; maximul e ${MAX_ZILE}.` })
      return
    }
  } else {
    res.status(400).json({ ok: false, error: 'bad_request', message: 'Trimite `date`, sau `from` și `to`.' })
    return
  }

  const limitRaw = Number(q(req, 'limit') ?? 500)
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 1000) : 500
  const cursor = q(req, 'cursor')
  const includePending = q(req, 'include_pending') === 'true'
  const accountFilter = q(req, 'account')?.replace(/\D/g, '') || undefined

  // ---------- conturile și acoperirea ----------
  const [{ data: conturi }, { data: banci }] = await Promise.all([
    db.from('bank_accounts').select('id, institution_id, name, iban, currency, is_manual'),
    db.from('bank_institutions').select('id, name, status, last_synced_at'),
  ])

  const bancaDupaId = new Map((banci ?? []).map((b: Rand) => [b.id, b]))

  // Conturile manuale n-au tranzacții și n-au ce căuta în acoperire.
  let incluse = (conturi ?? []).filter((c: Rand) => !c.is_manual)
  if (accountFilter) incluse = incluse.filter((c: Rand) => ultimele4(c.iban) === accountFilter)

  if (accountFilter && incluse.length === 0) {
    res.status(400).json({ ok: false, error: 'bad_request', message: `Niciun cont cu terminația ${accountFilter}.` })
    return
  }

  const coverage = incluse.map((c: Rand) => {
    const b = bancaDupaId.get(c.institution_id)
    // O zi e completă doar după ce s-a terminat ȘI a rulat o sincronizare după
    // ea. Ziua în care a rulat ultima sincronizare nu e completă: pot veni
    // tranzacții până la miezul nopții.
    const completeThrough = b?.last_synced_at
      ? cuOZiInUrma(ziLocala(new Date(b.last_synced_at)))
      : null
    return {
      bank: b?.name ?? 'necunoscută',
      account: mascheaza(c.iban) ?? c.name,
      name: c.name,
      status: b?.status ?? 'unknown',
      synced_at: b?.last_synced_at ?? null,
      complete_through: completeThrough,
      _id: c.id,
      _activa: b?.status === 'active',
    }
  })

  const acoperit = coverage.some((c) =>
    c._activa && c.complete_through != null && c.complete_through >= (to as string),
  )

  const coveragePublic = coverage.map(({ _id, _activa, ...rest }) => rest)

  // ---------- tranzacțiile ----------
  let query = db.from('bank_transactions')
    .select('external_id, account_id, amount, currency, direction, description, counterparty, counterparty_iban, counterparty_source, reference, bank_code, status, is_internal, booking_date, value_date, booked_at, raw')
    .in('account_id', incluse.map((c: Rand) => c.id))
    .gte('booking_date', from as string)
    .lte('booking_date', to as string)
    .order('booking_date', { ascending: true })
    .order('external_id', { ascending: true })
    .limit(limit + 1)

  if (!includePending) query = query.eq('status', 'booked')

  // Cursorul e perechea (booking_date, external_id) a ultimului rând trimis.
  // Ordonarea e pe aceleași două câmpuri, deci paginarea nu sare și nu repetă.
  if (cursor) {
    let c: { d?: string; i?: string }
    try { c = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) } catch { c = {} }
    if (!c.d || !c.i) {
      res.status(400).json({ ok: false, error: 'bad_request', message: 'Cursor invalid.' })
      return
    }
    query = query.or(`booking_date.gt.${c.d},and(booking_date.eq.${c.d},external_id.gt.${c.i})`)
  }

  const { data: randuri, error } = await query
  if (error) {
    res.status(500).json({ ok: false, error: 'database_error', message: error.message })
    return
  }

  const maiSunt = (randuri ?? []).length > limit
  const pagina = (randuri ?? []).slice(0, limit)
  const contDupaId = new Map(incluse.map((c: Rand) => [c.id, c]))

  const transactions = pagina.map((t: Rand) => {
    const cont = contDupaId.get(t.account_id)
    const banca = cont ? bancaDupaId.get(cont.institution_id) : undefined
    const iesire = t.direction === 'out'
    return {
      id: t.external_id,
      bank: banca?.name ?? 'necunoscută',
      account: mascheaza(cont?.iban ?? null) ?? cont?.name ?? null,
      booking_date: t.booking_date,
      value_date: t.value_date,
      booked_at: t.booked_at,
      // Negativ la ieșiri, pozitiv la intrări. `direction` spune același lucru,
      // explicit, ca să nu depindă nimeni de semn.
      amount: iesire ? -Math.abs(Number(t.amount)) : Math.abs(Number(t.amount)),
      currency: t.currency,
      direction: iesire ? 'debit' : 'credit',
      counterparty_name: t.counterparty,
      counterparty_iban: mascheaza(t.counterparty_iban),
      // ING nu trimite contrapartea în câmpuri: numele și IBAN-ul sunt scoase
      // din textul plății. `counterparty_source` spune de unde vine fiecare, ca
      // să nu fie tratată o extragere ca pe un fapt garantat de bancă.
      counterparty_source: t.counterparty_source,
      // PSD2 nu transmite CUI-ul. Rămâne gol; a-l ghici din textul plății ar
      // însemna o presupunere într-un câmp citit ca fapt.
      counterparty_cui: null,
      description: t.description,
      reference: t.reference,
      type: felul(t, cont?.name ?? ''),
      // Eticheta proprie a băncii, din care iese `type`. Dacă încadrarea noastră
      // greșește, agentul are cu ce să o verifice.
      bank_label: t.bank_code,
      // Data la care s-a întâmplat plata, când diferă de cea a înregistrării.
      // ING o trimite ca dată, nu ca moment — de-aceea `booked_at` rămâne gol.
      transaction_date: t.raw?.transaction_date ?? null,
      status: t.status,
    }
  })

  // Lista goală înseamnă „n-au fost tranzacții" numai dacă perioada e acoperită.
  // Altfel, tăcerea ar fi citită ca o zi liniștită, când de fapt nu s-a sincronizat.
  if (transactions.length === 0 && !acoperit) {
    res.status(502).json({ ok: false, error: 'bank_unavailable', coverage: coveragePublic })
    return
  }

  const ultim = pagina[pagina.length - 1]
  res.status(200).json({
    ok: true,
    period: { from, to, timezone: TIMEZONE },
    coverage: coveragePublic,
    transactions,
    next_cursor: maiSunt && ultim
      ? Buffer.from(JSON.stringify({ d: ultim.booking_date, i: ultim.external_id }), 'utf8').toString('base64url')
      : null,
  })
}
