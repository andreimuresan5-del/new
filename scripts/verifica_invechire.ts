// Probe pe învechire și pe catalogul de casete.
//
// De ce există: pragurile hotărăsc dacă o cifră se citește ca fiind de azi sau
// nu, iar catalogul hotărăște ce i se cere agentului. Amândouă sunt liste
// scurte, exact felul de cod pe care nimeni nu-l mai recitește — și exact
// felul în care un „învechit" apare sau dispare greșit fără ca cineva să vadă.
//
// Rulare:  npx tsx scripts/verifica_invechire.ts

import {
  cadentaRaportului, etichetaCasetei, invechirea, invechireaZilei,
  PRAGURI, zileVechime, ziDeAzi,
} from '../src/features/cfo/invechire'
import {
  CADENTA_METRIC, CASETE_ASTEPTATE, CASETE_BANCI, CASETE_FURNIZORI,
  CASETE_MENIUL_ZILEI, CASETE_STOCURI, METRICI_ACASA, METRICI_BE,
  METRICI_TABLOU, SECTIUNI_VANZARI,
} from '../src/features/cfo/catalog'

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

const raport = (
  kind: 'daily' | 'weekly' | 'monthly' | 'adhoc', de_la: string, pana_la: string,
) => ({ kind, period_start: de_la, period_end: pana_la })

// ---------- zileVechime ----------

console.log('zileVechime')
e('aceeași zi', zileVechime('2026-12-19', '2026-12-19'), 0)
e('o zi', zileVechime('2026-12-18', '2026-12-19'), 1)
e('peste lună', zileVechime('2026-11-30', '2026-12-19'), 19)
e('viitor → 0', zileVechime('2026-12-25', '2026-12-19'), 0)

// ---------- cadența raportului ----------

console.log('cadentaRaportului')
e('o zi = zilnic', cadentaRaportului(raport('daily', '2026-12-18', '2026-12-18')), 'zilnic')
e('adhoc pe o zi tot zilnic', cadentaRaportului(raport('adhoc', '2026-12-17', '2026-12-17')), 'zilnic')
e('șapte zile = săptămânal', cadentaRaportului(raport('weekly', '2026-12-07', '2026-12-13')), 'saptamanal')
e('luna în curs', cadentaRaportului(raport('monthly', '2026-12-01', '2026-12-15')), 'lunar-in-curs')
e('luna închisă nu se învechește',
  cadentaRaportului(raport('monthly', '2026-11-01', '2026-11-30')), 'incheiat')
// Un adhoc care începe tot pe 1 NU e „luna în curs": altfel o perioadă
// oarecare ar primi pragul de două zile și ar striga învechit degeaba.
e('adhoc de pe 1 nu e luna în curs',
  cadentaRaportului(raport('adhoc', '2026-12-01', '2026-12-04')), 'incheiat')
e('fereastra de 28 de zile fără să fie lună',
  cadentaRaportului(raport('adhoc', '2026-11-09', '2026-12-06')), 'incheiat')

// ---------- pragurile cerute ----------

console.log('praguri')
e('zilnic = 2', PRAGURI.zilnic, 2)
e('săptămânal = 9', PRAGURI.saptamanal, 9)

const zilnic = (pana_la: string) => raport('daily', pana_la, pana_la)

// „zilnică peste 2 zile": la 2 zile încă nu, la 3 da.
e('zilnic, ieri', invechirea(zilnic('2026-12-18'), '2026-12-19').invechit, false)
e('zilnic, acum 2 zile', invechirea(zilnic('2026-12-17'), '2026-12-19').invechit, false)
e('zilnic, acum 3 zile', invechirea(zilnic('2026-12-16'), '2026-12-19').invechit, true)

const saptamanal = raport('weekly', '2026-12-07', '2026-12-13')
e('săptămânal la 6 zile', invechirea(saptamanal, '2026-12-19').invechit, false)
e('săptămânal la 9 zile', invechirea(saptamanal, '2026-12-22').invechit, false)
e('săptămânal la 10 zile', invechirea(saptamanal, '2026-12-23').invechit, true)

e('luna închisă nu e niciodată învechită',
  invechirea(raport('monthly', '2026-11-01', '2026-11-30'), '2027-03-01').invechit, false)

// ---------- eticheta ----------

console.log('eticheta')
e('textul cerut', invechirea(zilnic('2026-12-10'), '2026-12-19').eticheta,
  'învechit, ultima actualizare 10.12')
e('la zi nu scrie nimic', invechirea(zilnic('2026-12-18'), '2026-12-19').eticheta, null)
e('ziua cu zero în față', invechirea(zilnic('2026-12-01'), '2026-12-19').eticheta,
  'învechit, ultima actualizare 01.12')
// `etichetaCasetei` e scurtătura paginilor: trebuie să dea exact același text
// ca `invechirea`, altfel interfața și endpointul ar spune două lucruri.
e('scurtătura paginilor', etichetaCasetei(zilnic('2026-12-10'), new Date('2026-12-19T10:00:00+02:00')),
  invechirea(zilnic('2026-12-10'), '2026-12-19').eticheta)

// ---------- metricii ----------

console.log('metrici')
e('zilnic, 3 zile', invechireaZilei('2026-12-16', 'zilnic', '2026-12-19').invechit, true)
e('săptămânal, 3 zile', invechireaZilei('2026-12-16', 'saptamanal', '2026-12-19').invechit, false)
e('lunar, 20 de zile', invechireaZilei('2026-11-29', 'lunar', '2026-12-19').invechit, false)
e('lunar, 40 de zile', invechireaZilei('2026-11-09', 'lunar', '2026-12-19').invechit, true)
// Cazul real de pe 19.12: `cash_runway_weeks` are o singură valoare, din 06.12.
e('runway din 06.12 e învechit',
  invechireaZilei('2026-12-06', 'saptamanal', '2026-12-19').eticheta,
  'învechit, ultima actualizare 06.12')

// ---------- catalogul ----------

console.log('catalog')

// Fiecare id apare o singură dată: un id dublat ar fi raportat de două ori în
// `/api/agent/status`, cu stări care se pot bate cap în cap.
const ids = CASETE_ASTEPTATE.map((c) => c.id)
e('niciun id dublat', ids.length, new Set(ids).size)
e('fiecare casetă are tab și loc',
  CASETE_ASTEPTATE.filter((c) => !c.tab || !c.unde).length, 0)

// Listele paginilor trebuie să fie ÎN catalog — asta e tot rostul lui.
const inCatalog = (id: string) => ids.includes(id)
e('casetele Vânzări', SECTIUNI_VANZARI.flatMap((s) => s.casete).filter((c) => !inCatalog(c.id)), [])
e('casetele Meniul zilei', CASETE_MENIUL_ZILEI.filter((c) => !inCatalog(c.id)), [])
e('casetele Stocuri', CASETE_STOCURI.filter((c) => !inCatalog(c.id)), [])
e('casetele Bănci', CASETE_BANCI.filter((id) => !inCatalog(id)), [])
e('casetele Furnizori', CASETE_FURNIZORI.filter((id) => !inCatalog(id)), [])

// Metricii: Acasă cere exact tablou + break-even, fără dubluri.
e('Acasă = tablou + break-even', METRICI_ACASA.length, METRICI_TABLOU.length + METRICI_BE.length)
e('niciun metric dublat', METRICI_ACASA.length, new Set(METRICI_ACASA).size)
// Ritmurile: numai valori cunoscute. Un metric scris greșit în hartă nu rupe
// nimic — cade pe „saptamanal", pragul larg — dar o valoare inventată ar scoate
// `undefined` din `PRAGURI` și ar face „învechit" din orice.
e('numai ritmuri cunoscute',
  Object.values(CADENTA_METRIC).filter((c) => !['zilnic', 'saptamanal', 'lunar'].includes(c)), [])
// Harta ține și metricii barelor din Stocuri (`stock_days_*`), nu doar pe cei
// de pe Acasă, deci nu se cere să fie submulțime.
e('ritmurile de pe Acasă sunt în hartă sau săptămânale implicit',
  METRICI_ACASA.filter((m) => m in CADENTA_METRIC && !CADENTA_METRIC[m]).length, 0)

// Ziua de azi: funcția e cea pe care se sprijină toate etichetele.
e('ziDeAzi are formatul bazei', /^\d{4}-\d{2}-\d{2}$/.test(ziDeAzi()), true)

console.log(`\n${cazuri - cazute}/${cazuri} au trecut`)
if (cazute) process.exit(1)
