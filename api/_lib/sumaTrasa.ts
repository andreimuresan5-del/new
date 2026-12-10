// Suma trasă din linia ING — aceeași regulă ca în aplicație.
//
// GEMENE CU `src/features/banci/sumaTrasa.ts`. Se schimbă împreună, altfel
// agentul raportează alte fonduri proprii decât arată tabloul, iar o cifră
// care se contrazice singură nu se mai citește.
//
// Dublura nu e din lene: `api/` se publică pe Vercel ca funcții separate, cu
// package.json-ul lui, și nu poate importa din `src/` (ar trage React după
// el). Regula are zece rânduri; podul ar fi mai scump decât ele.

export type SursaSumeiTrase = 'metric' | 'sold'

export interface AlegereSumaTrasa {
  valoare: number | null
  sursa: SursaSumeiTrase | null
  zi: string | null
}

function bani(v: number): number {
  return Math.round(v * 100) / 100
}

export function zileIntre(de_la: string, pana_la: string): number {
  const [a1, l1, z1] = de_la.split('-').map(Number)
  const [a2, l2, z2] = pana_la.split('-').map(Number)
  return Math.round((Date.UTC(a2, l2 - 1, z2) - Date.UTC(a1, l1 - 1, z1)) / 86_400_000)
}

// 1. ultimul metric `credit_line_drawn` (pe grup), trimis de agent în fiecare
//    dimineață pentru ziua de ieri;
// 2. dacă lipsește, sau e mai vechi decât sincronizarea băncii: limita minus
//    soldul primit de la ING, minim zero.
//
// Un metric care acoperă ziua dinaintea sincronizării e la zi: el descrie o zi
// încheiată, iar sincronizarea de noapte rulează a doua zi dimineața.
export function alegeSumaTrasa(intrare: {
  metric: { zi: string; valoare: number } | null
  ziuaSincronizarii: string | null
  limita: number | null
  sold: number | null
}): AlegereSumaTrasa {
  const { metric, ziuaSincronizarii, limita, sold } = intrare

  const laZi = metric != null
    && (ziuaSincronizarii == null || zileIntre(metric.zi, ziuaSincronizarii) <= 1)

  if (metric && laZi) {
    return { valoare: metric.valoare, sursa: 'metric', zi: metric.zi }
  }
  if (limita != null && sold != null) {
    return { valoare: bani(Math.max(0, limita - sold)), sursa: 'sold', zi: null }
  }
  return { valoare: null, sursa: null, zi: null }
}
