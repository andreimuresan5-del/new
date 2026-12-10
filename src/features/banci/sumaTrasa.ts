// Cât e tras din linia de credit, și ce rămâne al firmei din soldul băncii.
//
// Stă separat de `api.ts` dinadins: aici nu se importă nici React, nici
// clientul Supabase, deci funcțiile se pot proba direct, pe cifre reale
// (scripts/verifica_suma_trasa.ts). Hook-urile din `api.ts` doar le dau datele.

export type SursaSumeiTrase = 'metric' | 'sold'

export interface AlegereSumaTrasa {
  valoare: number | null
  sursa: SursaSumeiTrase | null
  /** Ziua metricului, când cifra vine de acolo. */
  zi: string | null
  zile: number | null
  /** Metricul are mai mult de două zile: linia s-a putut mișca de atunci. */
  veche: boolean
}

// Bani, nu zecimale în virgulă mobilă: 500.000 − 478.728,54 dă
// 21.271,460000000021, iar cifra aia intră mai departe în alte scăderi.
function bani(v: number): number {
  return Math.round(v * 100) / 100
}

export function zileIntre(de_la: string, pana_la: string): number {
  const [a1, l1, z1] = de_la.split('-').map(Number)
  const [a2, l2, z2] = pana_la.split('-').map(Number)
  return Math.round((Date.UTC(a2, l2 - 1, z2) - Date.UTC(a1, l1 - 1, z1)) / 86_400_000)
}

// Suma trasă din linia ING (Extra'ROL).
//
// Până pe 10 dec 2026 era o cifră scrisă de mână în Ținte. Îmbătrânea tăcut:
// pe 06.12 scria 94.489,90 lei, iar fondurile proprii ieșeau din ea −414,94,
// când contul curent era de fapt pe zero. O greșeală care n-avea cum să se
// vadă singură.
//
// Acum se ia în ordinea asta:
//
//   1. ultimul metric `credit_line_drawn` (pe grup), pe care agentul CFO îl
//      trimite în fiecare dimineață pentru ziua de ieri;
//   2. dacă lipsește, sau dacă e mai vechi decât sincronizarea băncii:
//      limita − soldul primit de la ING pe contul liniei, minim zero.
//
// Calea a doua presupune că soldul propriu al contului e zero — adevărat
// pentru un cont pe care banca îl mătură în fiecare seară. Verificat pe
// 10.12.2026: metricul zilei (21.271,46) și calculul din sold
// (500.000 − 478.728,54) dau exact aceeași cifră.
export function alegeSumaTrasa(intrare: {
  metric: { zi: string; valoare: number } | null
  /** Ziua ultimei sincronizări a băncii, YYYY-MM-DD. */
  ziuaSincronizarii: string | null
  azi: string
  limita: number | null
  /** Soldul XPCD primit de la ING pe contul liniei. */
  sold: number | null
}): AlegereSumaTrasa {
  const { metric, ziuaSincronizarii, azi, limita, sold } = intrare

  // „Mai vechi decât sincronizarea": metricul descrie o zi încheiată, iar
  // sincronizarea de noapte rulează a doua zi dimineața. Deci un metric care
  // acoperă ziua dinaintea sincronizării e la zi; mai puțin de atât, nu.
  // Comparat direct cu ziua sincronizării, metricul ar fi ieșit mereu vechi și
  // prima cale n-ar fi fost folosită niciodată.
  const laZi = metric != null
    && (ziuaSincronizarii == null || zileIntre(metric.zi, ziuaSincronizarii) <= 1)

  if (metric && laZi) {
    const zile = Math.max(0, zileIntre(metric.zi, azi))
    return { valoare: metric.valoare, sursa: 'metric', zi: metric.zi, zile, veche: zile > 2 }
  }

  if (limita != null && sold != null) {
    // Minim zero: un sold mai mare decât limita ar da o sumă trasă negativă,
    // adică o linie trasă „în minus", ceea ce nu înseamnă nimic.
    return { valoare: bani(Math.max(0, limita - sold)), sursa: 'sold', zi: null, zile: null, veche: false }
  }

  return { valoare: null, sursa: null, zi: null, zile: null, veche: false }
}

// Soldul propriu al unui cont curent, când banca are linie de credit legată.
//
// ING trimite UN SINGUR sold, de tip XPCD („Expected balance"), și acela
// include linia netrasă: 478k pe ecran sunt aproape în întregime credit
// neatins, nu bani ai firmei. Nu există câmp separat în API — verificat pe
// 06.12.2026, răspunsul conține o singură intrare.
//
// Deci soldul propriu se DEDUCE: afișat − (limită − tras). E o deducție, nu
// o cifră primită de la bancă, și pagina spune asta.
//
// `trasa` e suma trasă când o știm din altă parte decât din cifra scrisă de om
// (vezi alegeSumaTrasa). Lipsă, se cade pe `linie.balance`, care pentru
// creditele nelegate rămâne singura sursă.
export function soldPropriu(
  soldAfisat: number,
  linie: { limit_amount: number | null; balance: number | null } | undefined,
  trasa?: number | null,
): { valoare: number; dedus: boolean } {
  const folosit = trasa ?? linie?.balance ?? null
  if (!linie || linie.limit_amount == null || folosit == null) {
    return { valoare: soldAfisat, dedus: false }
  }
  const netrasa = linie.limit_amount - folosit
  return { valoare: bani(soldAfisat - netrasa), dedus: true }
}
