// Probe pe alegerea casetelor: fiecare casetă din raportul ei.
//
// Tiparul din fixtură e cel real de pe 11.12.2026, cel care a scos bug-ul:
// rapoarte `adhoc` zilnice care au numai `stocuri-gestiuni*`, și un `weekly`
// mai vechi care are și `intrari-vs-vanzari*` și `food-cost*`. Regula veche
// alegea UN raport pe tot tabul (primul cu `stocuri-gestiuni*` — adică cel
// zilnic) și căuta restul casetelor tot acolo, unde nu existau.
//
// Rulare:  npx tsx scripts/verifica_casete.ts

import { casetaProaspata, perioadaCasetei } from '../src/features/cfo/caseteProaspete'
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

verifica(
  'felul cerut restrânge căutarea (regula tabului Vânzări)',
  casetaProaspata(RAPOARTE, 'stocuri-gestiuni', 'grup', 'weekly')?.c.value,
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

console.log(`\n${cazuri - cazute}/${cazuri} au trecut`)
process.exit(cazute === 0 ? 0 : 1)
