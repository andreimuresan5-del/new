// Probe pe suma trasă din linia ING și pe banii proprii.
//
// Cifrele principale sunt reale, luate din bază pe 11.12.2026: metricul
// agentului pentru ziua aceea, soldul XPCD al contului ···4983 și limita.
// Ele sunt exact cazul care a dat banii proprii negativi.
//
// Rulare:  npx tsx scripts/verifica_suma_trasa.ts

import { alegeSumaTrasa, disponibilPeLinie, fonduriCont } from '../src/features/banci/sumaTrasa'
import {
  alegeSumaTrasa as alegeAgent,
  disponibilPeLinie as disponibilAgent,
  fonduriCont as fonduriAgent,
} from '../api/_lib/sumaTrasa'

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

// 11.12.2026, cifrele reale.
const LIMITA = 500_000
const XPCD = 456_932.38
const METRIC = 26_053.97
const DISPONIBIL = 473_946.03 // verificat în aplicația ING
const IN_ASTEPTARE = 17_013.65

console.log('suma trasă: numai din metric')

verifica(
  'metricul zilei → se ia metricul',
  alegeSumaTrasa({ metric: { zi: '2026-12-11', valoare: METRIC }, azi: '2026-12-11' }),
  { valoare: METRIC, sursa: 'metric', zi: '2026-12-11', zile: 0, veche: false },
)

verifica(
  'fără metric → necunoscut, NU se deduce din sold',
  alegeSumaTrasa({ metric: null, azi: '2026-12-11' }),
  { valoare: null, sursa: null, zi: null, zile: null, veche: false },
)

verifica(
  'metric vechi → se ia tot el, dar marcat vechi',
  alegeSumaTrasa({ metric: { zi: '2026-12-07', valoare: METRIC }, azi: '2026-12-11' }),
  { valoare: METRIC, sursa: 'metric', zi: '2026-12-07', zile: 4, veche: true },
)

verifica(
  'exact două zile → încă fără avertisment',
  alegeSumaTrasa({ metric: { zi: '2026-12-09', valoare: METRIC }, azi: '2026-12-11' }),
  { valoare: METRIC, sursa: 'metric', zi: '2026-12-09', zile: 2, veche: false },
)

console.log('\ndisponibil pe linie: din limită și trasă, nu din sold')

verifica('limită − trasă', disponibilPeLinie(LIMITA, METRIC), DISPONIBIL)
verifica('fără trasă → nu se poate spune', disponibilPeLinie(LIMITA, null), null)

console.log('\nbani proprii ING')

verifica(
  'cazul de azi: scăderea iese negativă → banii proprii sunt 0, minusul se arată',
  fonduriCont(XPCD, { limit_amount: LIMITA }, METRIC),
  { proprii: 0, dedus: true, inAsteptare: IN_ASTEPTARE },
)

verifica(
  'cont cu bani peste linia netrasă → banii proprii ies normal, fără așteptare',
  fonduriCont(480_000, { limit_amount: LIMITA }, METRIC),
  { proprii: 6_053.97, dedus: true, inAsteptare: 0 },
)

verifica(
  'fără suma trasă → nu se scade nimic, soldul rămâne cum e',
  fonduriCont(XPCD, { limit_amount: LIMITA }, null),
  { proprii: XPCD, dedus: false, inAsteptare: 0 },
)

verifica(
  'fără linie → soldul rămâne cum e',
  fonduriCont(1_234.5, undefined, null),
  { proprii: 1_234.5, dedus: false, inAsteptare: 0 },
)

// Cazul vechi, de pe 10.12: acolo scăderea ieșea exact zero. Rămâne ca probă
// că regula nouă nu strică ziua în care lucrurile se potriveau.
verifica(
  '10.12, când soldul se potrivea exact: bani proprii 0, fără așteptare',
  fonduriCont(478_728.54, { limit_amount: LIMITA }, 21_271.46),
  { proprii: 0, dedus: true, inAsteptare: 0 },
)

console.log('\naceeași regulă în aplicație și în contextul agentului')

const metrici = [
  { zi: '2026-12-11', valoare: METRIC },
  { zi: '2026-12-07', valoare: METRIC },
  null,
]
for (const [i, m] of metrici.entries()) {
  const aplicatie = alegeSumaTrasa({ metric: m, azi: '2026-12-11' })
  const agent = alegeAgent(m)
  verifica(
    `suma trasă, cazul ${i + 1}`,
    { valoare: agent.valoare, sursa: agent.sursa, zi: agent.zi },
    { valoare: aplicatie.valoare, sursa: aplicatie.sursa, zi: aplicatie.zi },
  )
}

const solduri: [number, number | null][] = [
  [XPCD, METRIC], [480_000, METRIC], [XPCD, null], [478_728.54, 21_271.46],
]
for (const [i, [sold, trasa]] of solduri.entries()) {
  verifica(
    `bani proprii, cazul ${i + 1}`,
    fonduriAgent(sold, LIMITA, trasa),
    fonduriCont(sold, { limit_amount: LIMITA }, trasa),
  )
  verifica(
    `disponibil, cazul ${i + 1}`,
    disponibilAgent(LIMITA, trasa),
    disponibilPeLinie(LIMITA, trasa),
  )
}

console.log(`\n${cazuri - cazute}/${cazuri} au trecut`)
process.exit(cazute === 0 ? 0 : 1)
