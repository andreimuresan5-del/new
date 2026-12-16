// Probe pe alegerea casetelor: fiecare casetă din raportul ei.
//
// Tiparul din fixtură e cel real de pe 11.12.2026, cel care a scos bug-ul:
// rapoarte `adhoc` zilnice care au numai `stocuri-gestiuni*`, și un `weekly`
// mai vechi care are și `intrari-vs-vanzari*` și `food-cost*`. Regula veche
// alegea UN raport pe tot tabul (primul cu `stocuri-gestiuni*` — adică cel
// zilnic) și căuta restul casetelor tot acolo, unde nu existau.
//
// Rulare:  npx tsx scripts/verifica_casete.ts

import {
  casetaProaspata, caseteNecunoscute, inceputulLunii, perioadaCasetei,
  rapoarteleLuniiCurente, sursaRaportului, tabulCasetei,
} from '../src/features/cfo/caseteProaspete'
import { saptamaniFinantare } from '../src/features/furnizori/finantare'
import type { Metrica } from '../src/features/metrici/api'
import type { Report } from '../src/features/cfo/api'

let cazuri = 0
let cazute = 0

function verifica(nume: string, primit: unknown, asteptat: unknown) {
  cazuri += 1
  const a = JSON.stringify(primit)
  const b = JSON.stringify(asteptat)
  if (a === b) {
    console.log(`  ok   ${nume}`)
  } else {
    cazute += 1
    console.log(`  CADE ${nume}\n         primit:   ${a}\n         așteptat: ${b}`)
  }
}

function caseta(id: string, location_id: number | null, value: number) {
  return { id, location_id, title: id, value, unit: 'RON' as const, verdict: '', light: null }
}

function raport(
  kind: Report['kind'], de_la: string, pana_la: string, scris: string,
  cards: ReturnType<typeof caseta>[],
): Report {
  return {
    id: `${kind}-${pana_la}`, kind, period_start: de_la, period_end: pana_la,
    headline: '', status_light: null, body_md: '', kpis: null,
    cards, decisions: null, created_at: `${scris}T07:23:00Z`,
  } as unknown as Report
}

// Rapoartele vin de la server cele mai noi întâi; le dăm amestecate dinadins,
// ca sortarea să fie probată, nu presupusă.
const RAPOARTE: Report[] = [
  raport('adhoc', '2026-12-09', '2026-12-09', '2026-12-10', [
    caseta('stocuri-gestiuni', null, 90),
    caseta('stocuri-gestiuni-astur', 1, 91),
    caseta('stocuri-gestiuni-dr', 2, 92),
  ]),
  raport('weekly', '2026-11-30', '2026-12-06', '2026-12-07', [
    caseta('stocuri-gestiuni', null, 70),
    caseta('intrari-vs-vanzari', null, 71),
    caseta('intrari-vs-vanzari-astur', 1, 72),
    caseta('intrari-vs-vanzari-dr', 2, 73),
    caseta('food-cost', null, 74),
    caseta('food-cost-astur', 1, 75),
    caseta('food-cost-dr', 2, 76),
  ]),
  raport('adhoc', '2026-12-10', '2026-12-10', '2026-12-11', [
    caseta('stocuri-gestiuni', null, 100),
    caseta('stocuri-gestiuni-astur', 1, 101),
    caseta('stocuri-gestiuni-dr', 2, 102),
  ]),
  raport('weekly', '2026-11-23', '2026-11-29', '2026-12-06', [
    caseta('intrari-vs-vanzari', null, 60),
    caseta('food-cost', null, 61),
  ]),
]

const ieri = (() => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
})()

// Se compară perioada acoperită, nu eticheta scrisă: eticheta e relativă la
// ziua de azi („ieri, 10.12"), iar o probă care depinde de data rulării cade
// singură peste o zi. Etichetele au probele lor, mai jos.
function ce(id: string, locatie: 'grup' | 1 | 2) {
  const g = casetaProaspata(RAPOARTE, id, locatie)
  return g ? { valoare: g.c.value, pana_la: g.raport.period_end, peGrup: g.peGrup } : null
}

console.log('tabul Stocuri: fiecare casetă din raportul ei')

verifica('stoc pe gestiuni, grup → zilnicul de 10.12',
  ce('stocuri-gestiuni', 'grup'), { valoare: 100, pana_la: '2026-12-10', peGrup: false })
verifica('stoc pe gestiuni, Astur → zilnicul de 10.12',
  ce('stocuri-gestiuni', 1), { valoare: 101, pana_la: '2026-12-10', peGrup: false })
verifica('stoc pe gestiuni, DR → zilnicul de 10.12',
  ce('stocuri-gestiuni', 2), { valoare: 102, pana_la: '2026-12-10', peGrup: false })

verifica('intrări vs vânzări, grup → săptămânalul 30.11–6.12',
  ce('intrari-vs-vanzari', 'grup'), { valoare: 71, pana_la: '2026-12-06', peGrup: false })
verifica('intrări vs vânzări, Astur → săptămânalul 30.11–6.12',
  ce('intrari-vs-vanzari', 1), { valoare: 72, pana_la: '2026-12-06', peGrup: false })
verifica('intrări vs vânzări, DR → săptămânalul 30.11–6.12',
  ce('intrari-vs-vanzari', 2), { valoare: 73, pana_la: '2026-12-06', peGrup: false })

verifica('food cost, grup → săptămânalul 30.11–6.12',
  ce('food-cost', 'grup'), { valoare: 74, pana_la: '2026-12-06', peGrup: false })
verifica('food cost, Astur → săptămânalul 30.11–6.12',
  ce('food-cost', 1), { valoare: 75, pana_la: '2026-12-06', peGrup: false })
verifica('food cost, DR → săptămânalul 30.11–6.12',
  ce('food-cost', 2), { valoare: 76, pana_la: '2026-12-06', peGrup: false })

console.log('\ncazuri la margine')

verifica('casetă care nu există nicăieri → null', ce('nu-exista', 'grup'), null)

verifica(
  'locație fără casetă proprie → se ia cea de grup, dar MARCATĂ',
  ce('stocuri-gestiuni', 1) && casetaProaspata(
    [RAPOARTE[3]], 'intrari-vs-vanzari', 1,
  )?.peGrup,
  true,
)

// Restrângerea e a celui care cheamă, nu a funcției: tabul Vânzări îi dă
// doar rapoartele felului ales, ca o casetă dintr-un zilnic să nu apară sub
// „Săptămâna".
verifica(
  'lista restrânsă de apelant (regula tabului Vânzări)',
  casetaProaspata(RAPOARTE.filter((r) => r.kind === 'weekly'), 'stocuri-gestiuni', 'grup')?.c.value,
  70,
)

console.log('\nperioada scrisă sub casetă')

verifica('o zi, ieri', perioadaCasetei(
  raport('adhoc', ieri, ieri, ieri, [])), `ieri, ${ieri.slice(8, 10)}.${ieri.slice(5, 7)}`)
verifica('o săptămână', perioadaCasetei(
  raport('weekly', '2026-11-30', '2026-12-06', '2026-12-07', [])), 'săpt. 30.11–06.12')
verifica('o lună', perioadaCasetei(
  raport('monthly', '2026-11-01', '2026-11-30', '2026-12-01', [])), 'luna 01.11–30.11')
verifica('altceva', perioadaCasetei(
  raport('adhoc', '2026-12-01', '2026-12-03', '2026-12-04', [])), '01.12–03.12')

console.log('\nrapoartele lunii în curs')

// 14 dec 2026: luna în curs începe pe 1 dec. Închiderea lui noiembrie e tot
// `monthly`, dar începe pe 1 nov — n-are ce căuta pe luna curentă.
const ACUM = new Date('2026-12-14T09:00:00Z')
const LUNARE: Report[] = [
  raport('monthly', '2026-11-01', '2026-11-30', '2026-12-01', [
    caseta('vz-canale', null, 11),
  ]),
  raport('monthly', '2026-12-01', '2026-12-13', '2026-12-14', [
    caseta('vz-canale', null, 22),
    caseta('vz-canale-astur', 1, 23),
    caseta('vz-canale-dr', 2, 24),
    caseta('mz-profit', null, 25),
  ]),
  raport('monthly', '2026-12-01', '2026-12-12', '2026-12-13', [
    caseta('vz-canale', null, 20),
    caseta('vz-top-flop', null, 21),
  ]),
]

verifica('prima zi a lunii', inceputulLunii(ACUM), '2026-12-01')

verifica(
  'închiderea lunii trecute NU intră în luna curentă',
  rapoarteleLuniiCurente(LUNARE, ACUM).map((r) => `${r.period_start}→${r.period_end}`),
  ['2026-12-01→2026-12-13', '2026-12-01→2026-12-12'],
)

const aleLunii = rapoarteleLuniiCurente(LUNARE, ACUM)

verifica('caseta lunii, grup → cel mai recent raport al lunii',
  casetaProaspata(aleLunii, 'vz-canale', 'grup')?.c.value, 22)
verifica('caseta lunii, Astur', casetaProaspata(aleLunii, 'vz-canale', 1)?.c.value, 23)
verifica('caseta lunii, DR', casetaProaspata(aleLunii, 'vz-canale', 2)?.c.value, 24)
verifica('o casetă care a căzut din raportul mai nou nu dispare',
  casetaProaspata(aleLunii, 'vz-top-flop', 'grup')?.c.value, 21)
verifica('casetă de meniul zilei pe lună', casetaProaspata(aleLunii, 'mz-profit', 'grup')?.c.value, 25)

verifica(
  'eticheta lunii începute',
  perioadaCasetei(raport('monthly', '2026-12-01', '2026-12-13', '2026-12-14', [])),
  'luna până la 13.12',
)
verifica(
  'fraza de sub casete',
  sursaRaportului(raport('monthly', '2026-12-01', '2026-12-13', '2026-12-14', [])),
  'din raportul lunii până la 13.12',
)
verifica(
  'luna închisă rămâne cum era',
  perioadaCasetei(raport('monthly', '2026-11-01', '2026-11-30', '2026-12-01', [])),
  'luna 01.11–30.11',
)

console.log('\ncasete necunoscute: nimic nu se mai pierde')

function casetaTab(id: string, tab?: string) {
  return { ...caseta(id, null, 1), ...(tab ? { tab } : {}) }
}

const CU_FURNIZORI: Report[] = [
  raport('weekly', '2026-12-07', '2026-12-13', '2026-12-14', [
    casetaTab('furnizori'),
    casetaTab('furnizori-termene-convenite'),
    casetaTab('furnizori-vechime'),
    casetaTab('furnizori-ceva-nou'),
    casetaTab('vz-canale'),
  ] as ReturnType<typeof caseta>[]),
  raport('weekly', '2026-11-30', '2026-12-06', '2026-12-07', [
    casetaTab('furnizori-si-mai-nou'),
    casetaTab('furnizori-ceva-nou'),
  ] as ReturnType<typeof caseta>[]),
]

const ASEZATE = ['furnizori', 'furnizori-termene-convenite', 'furnizori-vechime']

verifica(
  'tabul vine din id când agentul nu-l scrie',
  [tabulCasetei(caseta('furnizori-stoc', null, 1)), tabulCasetei(caseta('vz-canale', null, 1)),
    tabulCasetei(caseta('banci-linie', null, 1)), tabulCasetei(caseta('habar-n-am', null, 1))],
  ['furnizori', 'vanzari', 'banci', null],
)

verifica(
  'casetele neașezate ies la coadă, o dată fiecare, cele noi întâi',
  caseteNecunoscute(CU_FURNIZORI, 'furnizori', ASEZATE).map((x) => x.c.id),
  ['furnizori-ceva-nou', 'furnizori-si-mai-nou'],
)

verifica(
  'o casetă din alt tab nu intră în lista furnizorilor',
  caseteNecunoscute(CU_FURNIZORI, 'furnizori', ASEZATE).some((x) => x.c.id === 'vz-canale'),
  false,
)

verifica(
  'fără nimic neașezat, lista e goală',
  caseteNecunoscute(CU_FURNIZORI, 'furnizori',
    [...ASEZATE, 'furnizori-ceva-nou', 'furnizori-si-mai-nou']).length,
  0,
)

console.log('\ngolul de finanțare, pe săptămâni')

function met(metric: string, day: string, value: number, location_id: number | null = null): Metrica {
  return { metric, day, value, location_id, unit: 'RON', source: 'test' } as Metrica
}

const METRICI: Metrica[] = [
  met('supplier_financing_gap', '2026-12-06', 41000),
  met('payables_goods', '2026-12-06', 70000),
  met('supplier_financing_gap', '2026-12-13', -3000),
  met('payables_goods', '2026-12-13', 65000),
  met('stock_coverage_pct', '2026-12-13', 104.6),
  met('cash_cycle_days', '2026-12-13', 12.5),
  // Pe locație: nu se ia, graficul e pe grup.
  met('supplier_financing_gap', '2026-12-13', 999, 1),
  // Vecin fără linia principală în aceeași zi: nu face o săptămână.
  met('supplier_days', '2026-11-29', 30),
]

const serie = saptamaniFinantare(METRICI)

verifica('doar zilele cu linia principală, în ordine',
  serie.map((s) => s.zi), ['2026-12-06', '2026-12-13'])
verifica('golul poate fi negativ', serie[1].gol, -3000)
verifica('rândul de pe locație nu intră în grup', serie[1].gol !== 999, true)
verifica('vecinii lipsă rămân null, nu zero',
  [serie[0].stock_coverage_pct, serie[1].stock_coverage_pct], [null, 104.6])
verifica('fără metrici, serie goală', saptamaniFinantare([]).length, 0)

console.log(`\n${cazuri - cazute}/${cazuri} au trecut`)
process.exit(cazute === 0 ? 0 : 1)
