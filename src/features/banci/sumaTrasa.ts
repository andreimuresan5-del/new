// Cât e tras din linia de credit, și ce rămâne al firmei din soldul băncii.
//
// Stă separat de `api.ts` dinadins: aici nu se importă nici React, nici
// clientul Supabase, deci funcțiile se pot proba direct, pe cifre reale
// (scripts/verifica_suma_trasa.ts). Hook-urile din `api.ts` doar le dau datele.

export interface AlegereSumaTrasa {
  valoare: number | null
  /** Singura sursă rămasă e metricul; null înseamnă că nu știm. */
  sursa: 'metric' | null
  /** Ziua metricului. */
  zi: string | null
  zile: number | null
  /** Metricul are mai mult de două zile: linia s-a putut mișca de atunci. */
  veche: boolean
}

// Bani, nu zecimale în virgulă mobilă: 500.000 − 473.946,03 dă
// 26.053,969999999972, iar cifra aia intră mai departe în alte scăderi.
function bani(v: number): number {
  return Math.round(v * 100) / 100
}

export function zileIntre(de_la: string, pana_la: string): number {
  const [a1, l1, z1] = de_la.split('-').map(Number)
  const [a2, l2, z2] = pana_la.split('-').map(Number)
  return Math.round((Date.UTC(a2, l2 - 1, z2) - Date.UTC(a1, l1 - 1, z1)) / 86_400_000)
}

// Suma trasă din linia ING (Extra'ROL): NUMAI din metricul `credit_line_drawn`.
//
// A fost, pe rând, o cifră scrisă de mână în Ținte (îmbătrânea tăcut) și apoi
// un metric cu rezervă dedusă din sold: limita − XPCD. Rezerva aia a fost
// scoasă pe 11 dec 2026, fiindcă dă o sumă trasă prea mare. În ziua aceea:
//
//   metric (adevărul, verificat în aplicația ING)   26.053,97
//   limita − XPCD = 500.000 − 456.932,38            43.068
//
// Diferența de 17k nu e credit tras: XPCD-ul ING scade deja plățile
// programate și autorizările de card nedecontate. Deci soldul nu spune cât e
// tras din linie și nu are voie să fie folosit pentru asta. Fără metric,
// răspunsul cinstit e „nu știm”, nu o cifră plauzibilă și greșită.
export function alegeSumaTrasa(intrare: {
  metric: { zi: string; valoare: number } | null
  azi: string
}): AlegereSumaTrasa {
  const { metric, azi } = intrare
  if (!metric) return { valoare: null, sursa: null, zi: null, zile: null, veche: false }

  const zile = Math.max(0, zileIntre(metric.zi, azi))
  return { valoare: metric.valoare, sursa: 'metric', zi: metric.zi, zile, veche: zile > 2 }
}

export interface FonduriCont {
  /** Banii firmei. Niciodată negativi. */
  proprii: number
  /** S-a scăzut partea netrasă din linie, deci cifra e o deducție. */
  dedus: boolean
  /**
   * Cât lipsește din XPCD față de linia netrasă, când lipsește.
   * Sunt sume pe drum la ING — plăți programate, autorizări de card
   * nedecontate. Se ARATĂ, nu se scad de nicăieri.
   */
  inAsteptare: number
}

// Ce rămâne al firmei din soldul unui cont curent cu linie de credit legată.
//
// ING trimite UN SINGUR sold, de tip XPCD („Expected balance"), care include
// linia netrasă: 456k pe ecran sunt aproape în întregime credit neatins, nu
// bani ai firmei. Nu există câmp separat în API — verificat pe 06.12.2026,
// răspunsul conține o singură intrare. Deci partea proprie se DEDUCE:
// XPCD − (limită − trasă).
//
// Dar scăderea poate ieși negativă, fiindcă XPCD-ul a scăzut deja sume care
// n-au plecat încă. Pe 11.12.2026: 456.932,38 − 473.946,03 = −17.013,65.
// Asta NU înseamnă bani proprii negativi. Cât timp linia e trasă, contul stă
// pe linie: orice încasare rambursează linia întâi, deci partea proprie e
// practic zero. Minusul e marfă pe drum, și se arată separat.
export function fonduriCont(
  soldAfisat: number,
  linie: { limit_amount: number | null } | undefined,
  trasa: number | null,
): FonduriCont {
  if (!linie || linie.limit_amount == null || trasa == null) {
    return { proprii: soldAfisat, dedus: false, inAsteptare: 0 }
  }
  const netrasa = bani(linie.limit_amount - trasa)
  const brut = bani(soldAfisat - netrasa)
  return {
    proprii: Math.max(0, brut),
    dedus: true,
    inAsteptare: brut < 0 ? bani(-brut) : 0,
  }
}

/** Cât a mai rămas de tras din linie. Din limită și trasă, niciodată din sold. */
export function disponibilPeLinie(
  limita: number | null, trasa: number | null,
): number | null {
  if (limita == null || trasa == null) return null
  return bani(limita - trasa)
}
