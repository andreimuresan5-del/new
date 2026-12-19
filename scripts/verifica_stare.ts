// Probe pe ce întoarce `/api/agent/status`.
//
// Ruleaz-o înainte de orice schimbare în catalog sau în endpoint. Partea
// gânditoare stă în `api/_lib/stare.ts` tocmai ca să poată fi probată aici: din
// containerul în care se lucrează, nici `*.supabase.co`, nici `*.vercel.app` nu
// sunt accesibile, deci un apel la endpointul publicat nu se poate face. Fără
// fixturile astea, singura verificare ar fi „s-a publicat, pare în regulă" —
// exact felul în care s-au publicat, pe 8 dec 2026, patru versiuni greșite la rând.
//
// Tiparele sunt cele reale din bază pe 19 dec 2026: rapoarte `adhoc` zilnice
// care au numai casete de stoc, un `weekly` de luni, un `monthly` al lunii în
// curs trimis zilnic, și un `adhoc` de previziune pe toată luna, ale cărui
// casete nu sunt așezate de nicio pagină.
//
// Rulare:  npx tsx scripts/verifica_stare.ts

import { compuneStarea, idDeBaza, numeLocatie, sumar, tabulCasetei } from '../api/_lib/stare'
import type { MetricDinBaza, RaportDinBaza } from '../api/_lib/stare'

let cazuri = 0
let cazute = 0

function e(ce: string, primit: unknown, asteptat: unknown) {
  cazuri++
  const a = JSON.stringify(primit)
  const b = JSON.stringify(asteptat)
  if (a !== b) {
    cazute++
    console.error(`  ✗ ${ce}\n      primit:   ${a}\n      așteptat: ${b}`)
  }
}

const AZI = '2026-12-19'

// ---------- fixtura ----------

function r(
  id: string,
  kind: RaportDinBaza['kind'],
  de_la: string,
  pana_la: string,
  cards: { id: string; tab?: RaportDinBaza['cards'] extends undefined ? never : string; location_id?: number | null; title?: string }[],
): RaportDinBaza {
  return {
    id, kind, period_start: de_la, period_end: pana_la,
    created_at: `${pana_la}T05:30:00Z`, headline: `raport ${id}`,
    cards: cards as RaportDinBaza['cards'],
  }
}

const rapoarte: RaportDinBaza[] = [
  // Previziunea pe toată luna: casete pe care nicio pagină nu le așază.
  r('previziune', 'adhoc', '2026-12-01', '2026-12-31', [
    { id: 'previziune-iarna', tab: 'vanzari', title: 'Iarna' },
    { id: 'plan-cash-3-luni', tab: 'banci', title: 'Plan cash' },
  ]),
  // Raportul lunar al lunii în curs, trimis zilnic.
  r('lunar-in-curs', 'monthly', '2026-12-01', '2026-12-18', [
    { id: 'grup', location_id: null },
    { id: 'vz-canale', location_id: null },
  ]),
  // Zilnicul de ieri.
  r('zilnic-18', 'daily', '2026-12-18', '2026-12-18', [
    { id: 'grup', location_id: null },
    { id: 'astur', location_id: 1 },
    { id: 'vz-canale', location_id: null },
    { id: 'banci-fonduri', location_id: null },
  ]),
  // Adhoc-ul zilnic cu stocuri, cel care a scos bug-ul din 11.12.
  r('stoc-17', 'adhoc', '2026-12-17', '2026-12-17', [
    { id: 'stocuri-gestiuni', location_id: null },
    { id: 'stocuri-gestiuni-astur', location_id: 1 },
  ]),
  // Săptămânalul de luni: are casetele care vin o dată pe săptămână.
  r('saptamanal', 'weekly', '2026-12-07', '2026-12-13', [
    { id: 'food-cost', location_id: null },
    { id: 'food-cost-astur', location_id: 1 },
    { id: 'food-cost-dr', location_id: 2 },
    { id: 'intrari-vs-vanzari', location_id: null },
    { id: 'stocuri-saptamana-astur', tab: 'stocuri', location_id: 1, title: 'Stoc săptămână' },
    { id: 'vz-top-flop', location_id: null },
  ]),
  // Un raport mai vechi, cu o casetă care de atunci n-a mai venit.
  r('vechi', 'weekly', '2026-11-30', '2026-12-06', [
    { id: 'furnizori-termene', location_id: null },
  ]),
]

const metrici: MetricDinBaza[] = [
  { metric: 'revenue_net', location_id: null, day: '2026-12-18', value: 21000 },
  { metric: 'revenue_net', location_id: 1, day: '2026-12-18', value: 8000 },
  { metric: 'revenue_net', location_id: null, day: '2026-12-17', value: 19000 },
  { metric: 'cash_runway_weeks', location_id: null, day: '2026-12-06', value: 3.2 },
  { metric: 'ebitda_mtd', location_id: null, day: '2026-12-13', value: -4100 },
  { metric: 'be_fixed_month', location_id: null, day: '2026-12-01', value: 422600 },
]

const ceruti = [
  'revenue_net', 'cash_runway_weeks', 'ebitda_mtd', 'be_fixed_month',
  'revenue_per_labour_hour',
]

const s = compuneStarea({ rapoarte, metrici, ceruti, azi: AZI })
const caseta = (id: string) => s.cards.find((c) => c.id === id)!

// ---------- 1. rapoartele pe feluri ----------

console.log('rapoarte')
e('câte zilnice', s.reports.daily.total, 1)
e('câte săptămânale', s.reports.weekly.total, 2)
e('câte lunare', s.reports.monthly.total, 1)
e('câte adhoc', s.reports.adhoc.total, 2)
e('numărul de casete', s.reports.weekly.latest[0].cards, 6)
e('cadența raportului', s.reports.monthly.latest[0].cadence, 'lunar-in-curs')
e('vechimea raportului', s.reports.daily.latest[0].age_days, 1)

// ---------- 2. casetele ----------

console.log('casete')
e('cifra mare a grupului e găsită', caseta('grup').found, true)
e('din cel mai nou raport care o are', caseta('grup').from_report?.id, 'lunar-in-curs')
e('pe ce locații a venit', caseta('astur').locations, ['astur'])

// Sufixul de locație răspunde pentru id-ul de bază: `food-cost-dr` nu e o
// casetă lipsă, e aceeași casetă scrisă pe locație.
e('sufixul de locație se pliază', caseta('food-cost').found, true)
e('toate cele trei locații', caseta('food-cost').locations, ['grup', 'astur', 'dr'])
e('stocuri-gestiuni din adhoc-ul zilnic', caseta('stocuri-gestiuni').from_report?.kind, 'adhoc')

// Defalcarea pe feluri: asta spune ce vede omul la fiecare poziție a
// comutatorului. `food-cost` există numai în săptămânal, deci la „Ieri" ecranul
// e gol — deși caseta e „găsită".
e('food-cost nu e în zilnic', caseta('food-cost').by_kind?.daily, null)
e('food-cost e în săptămânal', caseta('food-cost').by_kind?.weekly?.day, '2026-12-13')
e('vz-canale e și în zilnic, și în lunar', [
  caseta('vz-canale').by_kind?.daily?.day, caseta('vz-canale').by_kind?.monthly?.day,
], ['2026-12-18', '2026-12-18'])

// Învechirea: aceleași praguri ca în interfață.
e('caseta de ieri nu e învechită', caseta('grup').stale, false)
e('caseta din 06.12 e învechită', caseta('furnizori-termene').stale, true)
e('eticheta ei', caseta('furnizori-termene').stale_label, 'învechit, ultima actualizare 06.12')
e('e marcată ca opțională (nume vechi)', caseta('furnizori-termene').optional, true)
e('săptămânalul de luni nu e încă învechit', caseta('food-cost').stale, false)

// Ce n-a venit niciodată.
e('mz-total lipsește', caseta('mz-total').found, false)
e('fără raport când lipsește', 'from_report' in caseta('mz-total'), false)
e('caseta lipsă e însemnată', caseta('mz-total').never_received, true)

// ---------- 3. casetele neașezate ----------

console.log('neașezate')
const nepusa = (id: string) => s.unplaced.find((u) => u.id === id)
e('previziunea apare ca neașezată', !!nepusa('previziune-iarna'), true)
// Vânzări și Stocuri au primit coada pe 19 dec 2026, ca Furnizori și Bănci:
// până atunci casetele astea erau trimise și nu se vedeau nicăieri.
e('la Vânzări se vede la coadă', nepusa('previziune-iarna')!.shown_at_end, true)
e('la Stocuri se vede la coadă', nepusa('stocuri-saptamana-astur')!.shown_at_end, true)
e('la Bănci se vede la coadă', nepusa('plan-cash-3-luni')!.shown_at_end, true)
e('sufixul se pliază și aici', nepusa('stocuri-saptamana-astur')!.id, 'stocuri-saptamana-astur')
e('tabul citit din casetă', nepusa('stocuri-saptamana-astur')!.tab, 'stocuri')
e('o casetă așteptată nu e „neașezată"', nepusa('food-cost'), undefined)
e('fiecare id o singură dată', s.unplaced.length, new Set(s.unplaced.map((u) => u.id)).size)

// ---------- 4. metricii ----------

console.log('metrici')
const met = (m: string, l: number | null) => s.metrics.find((x) => x.metric === m && x.location_id === l)!
e('ultima zi, nu prima', met('revenue_net', null).last_day, '2026-12-18')
e('valoarea zilei alese', met('revenue_net', null).value, 21000)
e('fiecare locație separat', met('revenue_net', 1).location, 'astur')
e('revenue_net zilnic, la zi', met('revenue_net', null).stale, false)
e('runway săptămânal, 13 zile → învechit', met('cash_runway_weeks', null).stale, true)
e('eticheta lui', met('cash_runway_weeks', null).stale_label, 'învechit, ultima actualizare 06.12')
e('ebitda la 6 zile, săptămânal → încă bun', met('ebitda_mtd', null).stale, false)
e('costurile fixe sunt lunare, 18 zile → bun', met('be_fixed_month', null).stale, false)
e('metricul necerut nu apare', s.metrics.find((m) => m.metric === 'cash_on_hand'), undefined)
e('ce n-a venit niciodată', s.fara, ['revenue_per_labour_hour'])
// `cash_runway_days` e același lucru ca `cash_runway_weeks`, în altă unitate:
// lipsa lui nu e de raportat ca problemă.
e('opționalii stau separat', compuneStarea({
  rapoarte, metrici, ceruti: [...ceruti, 'cash_runway_days'], azi: AZI,
}).faraOptionali, ['cash_runway_days'])
e('și nu intră în lista de reparat', compuneStarea({
  rapoarte, metrici, ceruti: [...ceruti, 'cash_runway_days'], azi: AZI,
}).fara, ['revenue_per_labour_hour'])

// ---------- ajutoarele ----------

console.log('ajutoare')
e('idDeBaza taie astur', idDeBaza('food-cost-astur'), 'food-cost')
e('idDeBaza taie dr', idDeBaza('furnizori-cumparari-dr'), 'furnizori-cumparari')
e('idDeBaza nu taie altceva', idDeBaza('vz-pranz-seara'), 'vz-pranz-seara')
e('locația 2 e dr', numeLocatie(2), 'dr')
e('fără locație = grup', numeLocatie(null), 'grup')
e('tabul scris de agent bate prefixul',
  tabulCasetei({ id: 'vz-ceva', tab: 'banci' }), 'banci')
e('tabul dedus din prefix', tabulCasetei({ id: 'mz-ceva' }), 'meniul-zilei')
e('id nepotrivit nicăieri', tabulCasetei({ id: 'ceva' }), null)

// ---------- sumarul ----------

console.log('sumar')
const sm = sumar(s, rapoarte.length, ceruti.length, s.fara.length)
e('rapoarte', sm.reports_total, 6)
e('casete lipsă', sm.cards_missing, s.cards.filter((c) => !c.found).length)
e('casete învechite', sm.cards_stale, 1)
e('metrici lipsă', sm.metrics_missing, 1)
e('metrici învechiți', sm.metrics_stale, 1)

console.log(`\n${cazuri - cazute}/${cazuri} au trecut`)
if (cazute) process.exit(1)
