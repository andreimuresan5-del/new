// Probe pe `alegeSumaTrasa` și pe formula fondurilor proprii ING.
//
// Cifrele din primul caz sunt reale, luate din bază pe 10.12.2026: metricul
// agentului pentru 09.12 și soldul XPCD al contului ···4983. Faptul că ele
// cad pe aceeași valoare e tocmai dovada că ipoteza din calea a doua —
// contul măturat la zero în fiecare seară — ține.
//
// Rulare:  npx tsx scripts/verifica_suma_trasa.ts

import { alegeSumaTrasa, soldPropriu } from '../src/features/banci/sumaTrasa'
import { alegeSumaTrasa as alegeAgent } from '../api/_lib/sumaTrasa'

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

const LIMITA = 500_000
const XPCD = 478_728.54
const METRIC = 21_271.46

console.log('alegerea sursei')

verifica(
  'metricul de ieri, sincronizat azi → se ia metricul',
  alegeSumaTrasa({
    metric: { zi: '2026-12-09', valoare: METRIC },
    ziuaSincronizarii: '2026-12-10', azi: '2026-12-10', limita: LIMITA, sold: XPCD,
  }),
  { valoare: METRIC, sursa: 'metric', zi: '2026-12-09', zile: 1, veche: false },
)

verifica(
  'metricul lipsește → se calculează din sold',
  alegeSumaTrasa({
    metric: null, ziuaSincronizarii: '2026-12-10', azi: '2026-12-10', limita: LIMITA, sold: XPCD,
  }),
  { valoare: 21_271.46, sursa: 'sold', zi: null, zile: null, veche: false },
)

verifica(
  'agentul a sărit o zi, banca s-a sincronizat → se calculează din sold',
  alegeSumaTrasa({
    metric: { zi: '2026-12-09', valoare: METRIC },
    ziuaSincronizarii: '2026-12-11', azi: '2026-12-11', limita: LIMITA, sold: XPCD,
  }),
  { valoare: 21_271.46, sursa: 'sold', zi: null, zile: null, veche: false },
)

verifica(
  'banca nu s-a mai sincronizat → metricul rămâne, chiar vechi',
  alegeSumaTrasa({
    metric: { zi: '2026-12-05', valoare: 94_489.9 },
    ziuaSincronizarii: null, azi: '2026-12-10', limita: LIMITA, sold: XPCD,
  }),
  { valoare: 94_489.9, sursa: 'metric', zi: '2026-12-05', zile: 5, veche: true },
)

verifica(
  'metric de acum trei zile, cu sincronizare la fel de veche → avertisment',
  alegeSumaTrasa({
    metric: { zi: '2026-12-07', valoare: METRIC },
    ziuaSincronizarii: '2026-12-08', azi: '2026-12-10', limita: LIMITA, sold: XPCD,
  }),
  { valoare: METRIC, sursa: 'metric', zi: '2026-12-07', zile: 3, veche: true },
)

verifica(
  'exact două zile → încă fără avertisment',
  alegeSumaTrasa({
    metric: { zi: '2026-12-08', valoare: METRIC },
    ziuaSincronizarii: '2026-12-09', azi: '2026-12-10', limita: LIMITA, sold: XPCD,
  }),
  { valoare: METRIC, sursa: 'metric', zi: '2026-12-08', zile: 2, veche: false },
)

verifica(
  'sold peste limită → suma trasă e zero, nu negativă',
  alegeSumaTrasa({
    metric: null, ziuaSincronizarii: '2026-12-10', azi: '2026-12-10',
    limita: LIMITA, sold: 520_000,
  }),
  { valoare: 0, sursa: 'sold', zi: null, zile: null, veche: false },
)

verifica(
  'nici metric, nici limită → fără date',
  alegeSumaTrasa({
    metric: null, ziuaSincronizarii: '2026-12-10', azi: '2026-12-10', limita: null, sold: XPCD,
  }),
  { valoare: null, sursa: null, zi: null, zile: null, veche: false },
)

console.log('\nfondurile proprii ING')

const linie = { limit_amount: LIMITA, balance: 94_489.9 }

verifica(
  'XPCD − (limită − tras), cu suma trasă de azi → contul e pe zero',
  soldPropriu(XPCD, linie, METRIC),
  { valoare: 0, dedus: true },
)

verifica(
  'cu cifra veche scrisă de mână ar fi ieșit altceva',
  soldPropriu(XPCD, linie),
  { valoare: Math.round((XPCD - (LIMITA - 94_489.9)) * 100) / 100, dedus: true },
)

verifica(
  'fără linie, soldul rămâne cum e',
  soldPropriu(1234.5, undefined),
  { valoare: 1234.5, dedus: false },
)

// Copia din `api/_lib/sumaTrasa.ts` trebuie să dea exact aceeași cifră: dacă
// se depărtează, agentul raportează alte fonduri proprii decât arată tabloul.
console.log('\naceeași regulă în aplicație și în contextul agentului')

const intrari = [
  { metric: { zi: '2026-12-09', valoare: METRIC }, ziuaSincronizarii: '2026-12-10', limita: LIMITA, sold: XPCD },
  { metric: null, ziuaSincronizarii: '2026-12-10', limita: LIMITA, sold: XPCD },
  { metric: { zi: '2026-12-09', valoare: METRIC }, ziuaSincronizarii: '2026-12-11', limita: LIMITA, sold: XPCD },
  { metric: { zi: '2026-12-05', valoare: 94_489.9 }, ziuaSincronizarii: null, limita: LIMITA, sold: XPCD },
  { metric: null, ziuaSincronizarii: '2026-12-10', limita: LIMITA, sold: 520_000 },
  { metric: null, ziuaSincronizarii: '2026-12-10', limita: null, sold: XPCD },
]

for (const [i, intrare] of intrari.entries()) {
  const aplicatie = alegeSumaTrasa({ ...intrare, azi: '2026-12-10' })
  const agent = alegeAgent(intrare)
  verifica(
    `cazul ${i + 1}: aceeași valoare, aceeași sursă, aceeași zi`,
    { valoare: agent.valoare, sursa: agent.sursa, zi: agent.zi },
    { valoare: aplicatie.valoare, sursa: aplicatie.sursa, zi: aplicatie.zi },
  )
}

console.log(`\n${cazuri - cazute}/${cazuri} au trecut`)
process.exit(cazute === 0 ? 0 : 1)
