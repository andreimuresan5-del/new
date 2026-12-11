// Suma trasă din linia ING și banii proprii — aceeași regulă ca în aplicație.
//
// GEMENE CU `src/features/banci/sumaTrasa.ts`. Se schimbă împreună, altfel
// agentul raportează alte fonduri proprii decât arată tabloul, iar o cifră
// care se contrazice singură nu se mai citește.
//
// Dublura nu e din lene: `api/` se publică pe Vercel ca funcții separate, cu
// package.json-ul lui, și nu poate importa din `src/` (ar trage React după
// el). Regula are douăzeci de rânduri; podul ar fi mai scump decât ele.

export interface AlegereSumaTrasa {
  valoare: number | null
  /** Singura sursă rămasă e metricul; null înseamnă că nu știm. */
  sursa: 'metric' | null
  zi: string | null
}

function bani(v: number): number {
  return Math.round(v * 100) / 100
}

// Suma trasă vine NUMAI din metricul `credit_line_drawn`.
//
// Rezerva „limită − XPCD" a fost scoasă pe 11 dec 2026: dădea o sumă trasă
// prea mare. În ziua aceea, metricul (adevărul, verificat în aplicația ING)
// era 26.053,97, iar limita − XPCD dădea 43.068. Diferența nu e credit tras:
// XPCD-ul ING scade deja plăți programate și autorizări de card nedecontate.
// Fără metric, răspunsul cinstit e „nu știm", nu o cifră plauzibilă și greșită.
export function alegeSumaTrasa(
  metric: { zi: string; valoare: number } | null,
): AlegereSumaTrasa {
  if (!metric) return { valoare: null, sursa: null, zi: null };
  return { valoare: metric.valoare, sursa: "metric", zi: metric.zi };
}

export interface FonduriCont {
  proprii: number;
  dedus: boolean;
  /** Sume pe drum la bancă. Se raportează, nu se scad de nicăieri. */
  inAsteptare: number;
}

// Banii firmei dintr-un cont cu linie de credit legată: XPCD − (limită − trasă),
// dar NICIODATĂ negativ.
//
// Scăderea poate ieși negativă fiindcă XPCD-ul a scăzut deja sume care n-au
// plecat încă. Pe 11.12.2026: 456.932,38 − 473.946,03 = −17.013,65. Asta nu
// înseamnă bani proprii negativi: cât timp linia e trasă, contul stă pe linie
// și orice încasare rambursează linia întâi, deci partea proprie e practic
// zero. Minusul e marfă pe drum și se raportează separat.
export function fonduriCont(
  soldAfisat: number,
  limita: number | null,
  trasa: number | null,
): FonduriCont {
  if (limita == null || trasa == null) {
    return { proprii: soldAfisat, dedus: false, inAsteptare: 0 };
  }
  const netrasa = bani(limita - trasa);
  const brut = bani(soldAfisat - netrasa);
  return {
    proprii: Math.max(0, brut),
    dedus: true,
    inAsteptare: brut < 0 ? bani(-brut) : 0,
  };
}

/** Cât a mai rămas de tras. Din limită și trasă, niciodată din sold. */
export function disponibilPeLinie(
  limita: number | null,
  trasa: number | null,
): number | null {
  if (limita == null || trasa == null) return null;
  return bani(limita - trasa);
}
