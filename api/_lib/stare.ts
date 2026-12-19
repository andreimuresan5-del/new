// Partea gânditoare a lui `/api/agent/status`, fără bază de date.
//
// Separată ca să poată fi probată: din sesiunea în care s-a scris, nici
// `*.supabase.co`, nici `*.vercel.app` nu sunt accesibile, deci singurul fel de
// a verifica logica e s-o rulezi pe fixturi. Vezi
// `scripts/verifica_stare.ts` — tiparele de acolo sunt cele reale din bază.

import {
  CASETE_ASTEPTATE, CADENTA_METRIC, METRICI_OPTIONALI, type TabCaseta,
} from '../../src/features/cfo/catalog'
import {
  cadentaRaportului, invechirea, invechireaZilei, zileVechime,
} from '../../src/features/cfo/invechire'

export interface CasetaDinBaza {
  id: string
  tab?: TabCaseta
  title?: string
  location_id?: number | null
}

export interface RaportDinBaza {
  id: string
  kind: 'daily' | 'weekly' | 'monthly' | 'adhoc'
  period_start: string
  period_end: string
  headline?: string | null
  created_at: string
  cards?: CasetaDinBaza[] | null
}

export interface MetricDinBaza {
  metric: string
  location_id: number | null
  day: string
  value: number | string
}

// Tabul unei casete: ce spune agentul, altfel după prefixul id-ului. Aceeași
// ordine ca în `caseteProaspete.tabulCasetei` — agentul știe mai bine despre ce
// a scris decât un șablon de nume.
const PREFIXE: { prefix: string; tab: TabCaseta }[] = [
  { prefix: 'vz-', tab: 'vanzari' },
  { prefix: 'mz-', tab: 'meniul-zilei' },
  { prefix: 'stocuri-', tab: 'stocuri' },
  { prefix: 'banci-', tab: 'banci' },
  { prefix: 'furnizori', tab: 'furnizori' },
]

export function tabulCasetei(c: CasetaDinBaza): TabCaseta | null {
  if (c.tab) return c.tab
  return PREFIXE.find((p) => c.id.startsWith(p.prefix))?.tab ?? null
}

// Casetele pe locație se scriu ori cu `location_id`, ori cu sufix în id
// (`food-cost-astur`). Ca să știm dacă id-ul cerut a fost primit, se taie
// sufixul: `food-cost-dr` răspunde pentru `food-cost`.
export function idDeBaza(id: string): string {
  return id.replace(/-(astur|dr)$/, '')
}

export function numeLocatie(l: number | null | undefined): string {
  if (l === 1) return 'astur'
  if (l === 2) return 'dr'
  return 'grup'
}

// Taburile care arată la coadă ce nu cunosc (`caseteNecunoscute`), la secțiunea
// „Restul casetelor trimise". În celelalte, o casetă neașezată chiar nu se vede
// nicăieri. Vânzări și Stocuri au primit coada pe 19 dec 2026; Meniul zilei
// încă n-are una, fiindcă n-a primit niciodată o casetă `mz-` neașezată.
const CU_COADA = new Set<TabCaseta>(['furnizori', 'banci', 'vanzari', 'stocuri'])

// Cât în urmă se uită. 120 de zile acoperă patru luni de rapoarte: destul ca
// „niciodată" să însemne într-adevăr niciodată pentru ritmul ăsta de lucru, și
// destul de puțin cât să nu care tot istoricul la fiecare apel.
export const ZILE = 120

export interface Intrare {
  /** Cele mai noi întâi, după `period_end` apoi `created_at`. */
  rapoarte: RaportDinBaza[]
  /** Cele mai noi întâi, după `day`. */
  metrici: MetricDinBaza[]
  /** Metricii ceruți de Acasă. */
  ceruti: string[]
  azi: string
}

export function compuneStarea(intrare: Intrare) {
  const { rapoarte, metrici, ceruti, azi } = intrare

  // ---------- 1. rapoartele, pe feluri ----------

  const descrie = (r: RaportDinBaza) => ({
    id: r.id,
    period_start: r.period_start,
    period_end: r.period_end,
    created_at: r.created_at,
    cards: (r.cards ?? []).length,
    cadence: cadentaRaportului(r),
    age_days: zileVechime(r.period_end, azi),
    headline: r.headline ?? null,
  })

  const FELURI = ['daily', 'weekly', 'monthly', 'adhoc'] as const
  const reports: Record<string, { total: number; latest: ReturnType<typeof descrie>[] }> = {}
  for (const fel of FELURI) {
    const ale = rapoarte.filter((r) => r.kind === fel)
    reports[fel] = { total: ale.length, latest: ale.slice(0, 7).map(descrie) }
  }

  // ---------- 2. casetele pe care le caută aplicația ----------

  // Cel mai recent raport care conține fiecare id. Se merge o singură dată prin
  // rapoarte, de la cel mai nou: primul care are id-ul e raportul din care l-ar
  // lua și pagina.
  const gasite = new Map<string, { r: RaportDinBaza; c: CasetaDinBaza }>()
  // Și pe feluri de raport. Tabul Vânzări și Meniul zilei au comutator de
  // perioadă, iar „Ieri" caută DOAR în rapoartele zilnice: o casetă care există
  // numai în săptămânal e „găsită" pentru endpoint, dar scrie „fără date încă"
  // pe ecran la „Ieri". Fără defalcarea asta, agentul ar citi „found: true" și
  // n-ar afla niciodată de ce omul se uită la un loc gol.
  const peFel = new Map<string, { r: RaportDinBaza; c: CasetaDinBaza }>()
  for (const r of rapoarte) {
    for (const c of r.cards ?? []) {
      const baza = idDeBaza(c.id)
      if (!gasite.has(baza)) gasite.set(baza, { r, c })
      const cheie = `${baza}|${r.kind}`
      if (!peFel.has(cheie)) peFel.set(cheie, { r, c })
    }
  }

  const cards = CASETE_ASTEPTATE.map((a) => {
    const g = gasite.get(a.id)
    if (!g) {
      return {
        tab: a.tab, id: a.id, where: a.unde, optional: !!a.optionala,
        found: false as const, never_received: true,
      }
    }
    const v = invechirea(g.r, azi)
    // Pe feluri: ce vede omul la fiecare poziție a comutatorului de perioadă.
    const by_kind: Record<string, { day: string; age_days: number; stale: boolean } | null> = {}
    for (const fel of ['daily', 'weekly', 'monthly'] as const) {
      const x = peFel.get(`${a.id}|${fel}`)
      by_kind[fel] = x
        ? {
          day: x.r.period_end,
          age_days: zileVechime(x.r.period_end, azi),
          stale: invechirea(x.r, azi).invechit,
        }
        : null
    }
    // Pe ce locații a venit id-ul ăsta, în raportul din care se citește.
    const locations = [...new Set((g.r.cards ?? [])
      .filter((c) => idDeBaza(c.id) === a.id)
      .map((c) => numeLocatie(c.location_id)))]
    return {
      tab: a.tab, id: a.id, where: a.unde, optional: !!a.optionala,
      found: true as const,
      from_report: {
        id: g.r.id, kind: g.r.kind,
        period_start: g.r.period_start, period_end: g.r.period_end,
        created_at: g.r.created_at,
      },
      day: g.r.period_end,
      by_kind,
      locations,
      age_days: v.zile,
      cadence: v.cadenta,
      stale: v.invechit,
      // Exact textul pe care îl vede omul sub casetă.
      stale_label: v.eticheta,
    }
  })

  // ---------- 3. casetele primite pe care nicio pagină nu le așază ----------

  const asteptate = new Set(CASETE_ASTEPTATE.map((a) => a.id))
  const nepuse = new Map<string, { r: RaportDinBaza; c: CasetaDinBaza }>()
  for (const r of rapoarte) {
    for (const c of r.cards ?? []) {
      const baza = idDeBaza(c.id)
      if (asteptate.has(baza) || asteptate.has(c.id)) continue
      if (!nepuse.has(baza)) nepuse.set(baza, { r, c })
    }
  }
  const unplaced = [...nepuse.values()].map(({ r, c }) => {
    const tab = tabulCasetei(c)
    return {
      id: c.id,
      tab,
      title: c.title ?? null,
      last_seen: r.period_end,
      from_report_kind: r.kind,
      // true = se vede totuși, la „Restul casetelor trimise".
      shown_at_end: tab ? CU_COADA.has(tab) : false,
    }
  })

  // ---------- 4. metricii ----------

  // Ultima zi pe fiecare (metric, locație). Rândurile vin cu cea mai nouă zi
  // prima, deci primul întâlnit e cel căutat.
  const ultima = new Map<string, MetricDinBaza>()
  const vazuti = new Set<string>()
  for (const m of metrici) {
    vazuti.add(m.metric)
    const cheie = `${m.metric}|${m.location_id ?? 'grup'}`
    if (!ultima.has(cheie)) ultima.set(cheie, m)
  }

  const metrics = [...ultima.values()]
    .map((m) => {
      const cadenta = CADENTA_METRIC[m.metric] ?? 'saptamanal'
      const v = invechireaZilei(m.day, cadenta, azi)
      return {
        metric: m.metric,
        location_id: m.location_id,
        location: numeLocatie(m.location_id),
        optional: METRICI_OPTIONALI.includes(m.metric),
        last_day: m.day,
        value: Number(m.value),
        age_days: v.zile,
        cadence: cadenta,
        stale: v.invechit,
        stale_label: v.eticheta,
      }
    })
    .sort((a, b) => a.metric === b.metric
      ? String(a.location_id ?? 0).localeCompare(String(b.location_id ?? 0))
      : a.metric.localeCompare(b.metric))

  // Lipsa se desparte: ce trebuie reparat de ce e doar de știut.
  const lipsesc = ceruti.filter((m) => !vazuti.has(m))
  const fara = lipsesc.filter((m) => !METRICI_OPTIONALI.includes(m))
  const faraOptionali = lipsesc.filter((m) => METRICI_OPTIONALI.includes(m))

  return {
    reports,
    cards,
    unplaced,
    metrics,
    /** Metricii ceruți fără niciun rând în fereastră. */
    fara,
    /** La fel, dar din cei de care aplicația se descurcă și fără. */
    faraOptionali,
  }
}

export function sumar(
  s: ReturnType<typeof compuneStarea>, rapoarte: number, ceruti: number, lipsa: number,
) {
  return {
    reports_total: rapoarte,
    cards_expected: s.cards.length,
    cards_missing: s.cards.filter((c) => !c.found).length,
    cards_stale: s.cards.filter((c) => c.found && c.stale).length,
    cards_unplaced: s.unplaced.length,
    metrics_expected: ceruti,
    metrics_missing: lipsa,
    metrics_stale: s.metrics.filter((m) => m.stale).length,
  }
}
