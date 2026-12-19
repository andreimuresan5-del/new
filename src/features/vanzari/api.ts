// Vânzările: ce se vede sub fiecare perioadă, și de unde vine cifra.
//
// Regula care ține tot ecranul cinstit: o casetă scrisă într-un raport zilnic
// nu apare niciodată sub „Săptămâna", și invers. Un „−8,9% vs sâmbăta trecută"
// citit sub titlul „Luna" e o minciună pe care nimeni n-o prinde la timp.
// De-aceea perioada alege RAPORTUL, nu doar filtrează casetele.

import { useMemo } from 'react'
import type { Caseta, Report, Severity } from '../cfo/api'
import type { CifraMare } from '../cfo/bucati'
import { useReports } from '../cfo/api'
import { etichetaCasetei, invechireaZilei } from '../cfo/invechire'
import {
  CASETE_LIVRARE, CIFRE_VANZARI, SECTIUNI_VANZARI, cuSufixe,
} from '../cfo/catalog'
import {
  casetaProaspata, caseteNecunoscute, perioadaCasetei, rapoarteleLuniiCurente,
} from '../cfo/caseteProaspete'
import {
  azi, cuZile, inceputDeLuna, locatiiCuDate, tintaCurenta, useMetrici, useTinte,
  valoareaZilei, type Metrica, type Tinta,
} from '../metrici/api'

export type Perioada = 'ieri' | 'saptamana' | 'luna'
export type AlegereLocatie = 'grup' | 1 | 2

export const PERIOADE: { cheie: Perioada; nume: string }[] = [
  { cheie: 'ieri', nume: 'Ieri' },
  { cheie: 'saptamana', nume: 'Săptămâna' },
  { cheie: 'luna', nume: 'Luna' },
]

export const LOCATII_ALEGERE: { cheie: AlegereLocatie; nume: string }[] = [
  { cheie: 'grup', nume: 'Grup' },
  { cheie: 1, nume: 'Astur' },
  { cheie: 2, nume: 'DR' },
]

export function numeLocatie(l: AlegereLocatie): string {
  return l === 'grup' ? 'grup' : l === 1 ? 'Astur' : 'Drunken Rat'
}

export type { CifraMare } from '../cfo/bucati'

// ---------- rapoartele perioadei ----------

export function ultimulRaport(rapoarte: Report[], kind: Report['kind']): Report | null {
  // Vin ordonate descrescător după perioadă; primul de felul cerut e cel nou.
  return rapoarte.find((r) => r.kind === kind) ?? null
}

export function caseta(raport: Report | null, id: string): Caseta | null {
  return raport?.cards?.find((c) => c.id === id) ?? null
}

// Caseta unei locații: întâi una scrisă chiar pentru ea, apoi varianta cu
// sufix. Dacă nu există, întoarcem caseta de grup, dar o MARCĂM — o cifră pe
// grup citită sub filtrul „Astur" e exact genul de eroare care nu se vede.
export function casetaLocatiei(
  raport: Report | null, id: string, locatie: AlegereLocatie,
): { c: Caseta; peGrup: boolean } | null {
  if (!raport) return null
  const toate = raport.cards ?? []
  if (locatie === 'grup') {
    const g = toate.find((c) => c.id === id && (c.location_id == null))
      ?? toate.find((c) => c.id === id)
    return g ? { c: g, peGrup: false } : null
  }
  const sufix = locatie === 1 ? 'astur' : 'dr'
  const aLocatiei = toate.find((c) => c.id === id && c.location_id === locatie)
    ?? toate.find((c) => c.id === `${id}-${sufix}`)
  if (aLocatiei) return { c: aLocatiei, peGrup: false }
  const g = toate.find((c) => c.id === id)
  return g ? { c: g, peGrup: true } : null
}

// ---------- luna, calculată din cfo_metrics ----------

function cuLuni(zi: string, n: number): string {
  const [an, luna, z] = zi.split('-').map(Number)
  const d = new Date(Date.UTC(an, luna - 1 + n, 1))
  // Ziua se păstrează, dar nu peste sfârșitul lunii: 31 ianuarie − 1 lună nu e
  // 3 martie. Luna mai scurtă se taie la ultima ei zi.
  const ultima = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  const zf = Math.min(z, ultima)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(zf).padStart(2, '0')}`
}

function zileleCuDate(
  randuri: Metrica[], metric: string, de_la: string, pana_la: string, locatie: AlegereLocatie,
): string[] {
  const zile = new Set<string>()
  for (const m of randuri) {
    if (m.metric !== metric || m.day < de_la || m.day > pana_la) continue
    zile.add(m.day)
  }
  return [...zile].sort().filter((zi) => valoareaZilei(randuri, metric, zi, locatie) != null)
}

function sumaFerestrei(
  randuri: Metrica[], de_la: string, pana_la: string, locatie: AlegereLocatie,
): { total: number; zile: number } | null {
  const zile = zileleCuDate(randuri, 'revenue_net', de_la, pana_la, locatie)
  if (zile.length === 0) return null
  let total = 0
  for (const zi of zile) total += valoareaZilei(randuri, 'revenue_net', zi, locatie) ?? 0
  return { total, zile: zile.length }
}

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

function ziScurta(zi: string): string {
  const [, l, z] = zi.split('-')
  return `${z}.${l}`
}

// Ținta lunară a locației. Pe grup nu există rând scris, deci se adună țintele
// locațiilor — dar numai dacă le avem pe toate: o țintă parțială ar face
// grupul să pară peste plan.
export function tintaLunara(tinte: Tinta[], locatie: AlegereLocatie, zi: string): number | null {
  if (locatie !== 'grup') {
    return tintaCurenta(tinte, 'revenue_net', locatie, zi)?.value ?? null
  }
  const peGrup = tintaCurenta(tinte, 'revenue_net', null, zi)?.value
  if (peGrup != null) return peGrup
  const a = tintaCurenta(tinte, 'revenue_net', 1, zi)?.value
  const d = tintaCurenta(tinte, 'revenue_net', 2, zi)?.value
  return a != null && d != null ? a + d : null
}

export function cifraLunii(
  randuri: Metrica[], tinte: Tinta[], locatie: AlegereLocatie, ziDeAzi = azi(),
): CifraMare {
  const gol = (verdict: string): CifraMare => ({
    value: null, unit: 'RON', delta_abs: null, delta_pct: null, delta_label: null,
    verdict, light: null, sursa: 'din vânzările zilnice (cfo_metrics)',
  })

  const start = inceputDeLuna(ziDeAzi)
  const zile = zileleCuDate(randuri, 'revenue_net', start, ziDeAzi, locatie)
  if (zile.length === 0) return gol('fără date încă')

  const ultimaZi = zile[zile.length - 1]
  const acum = sumaFerestrei(randuri, start, ultimaZi, locatie)!

  // Aceeași fereastră de calendar, luna trecută și anul trecut: 1–6 dec față de
  // 1–6 nov. Nu „primele n zile cu date" — dacă luna asta are o zi lipsă,
  // comparația s-ar muta pe altă dată fără să scrie nicăieri.
  const lunaTrecuta = sumaFerestrei(randuri, cuLuni(start, -1), cuLuni(ultimaZi, -1), locatie)
  const anulTrecut = sumaFerestrei(randuri, cuLuni(start, -12), cuLuni(ultimaZi, -12), locatie)

  const tinta = tintaLunara(tinte, locatie, ultimaZi)
  const [an, luna] = ultimaZi.split('-').map(Number)
  const zileInLuna = new Date(Date.UTC(an, luna, 0)).getUTCDate()
  const ziDinLuna = Number(ultimaZi.split('-')[2])
  const tintaProRata = tinta == null ? null : (tinta * ziDinLuna) / zileInLuna

  const delta_abs = lunaTrecuta ? acum.total - lunaTrecuta.total : null
  const delta_pct = lunaTrecuta && lunaTrecuta.total !== 0
    ? ((acum.total - lunaTrecuta.total) / lunaTrecuta.total) * 100 : null

  let light: Severity | null = null
  const bucati: string[] = []
  if (tintaProRata != null) {
    const fata = acum.total - tintaProRata
    light = fata >= 0 ? 'green' : fata > -tintaProRata * 0.1 ? 'yellow' : 'red'
    bucati.push(`${fata >= 0 ? '+' : '−'}${lei(Math.abs(fata))} lei față de ținta zilelor trecute (${lei(tintaProRata)} din ${lei(tinta!)})`)
  } else {
    bucati.push('fără țintă lunară scrisă')
  }
  if (anulTrecut) {
    const p = anulTrecut.total === 0 ? null
      : ((acum.total - anulTrecut.total) / anulTrecut.total) * 100
    if (p != null) bucati.push(`${p >= 0 ? '+' : '−'}${nr1.format(Math.abs(p)).replace(',0', '')}% față de anul trecut`)
  } else {
    bucati.push('fără an trecut pentru fereastra asta')
  }

  const randuriDetaliu = [
    '| | Perioadă | Vânzări fără TVA | Zile cu date |',
    '|---|---|---|---|',
    `| Luna asta | ${ziScurta(start)}–${ziScurta(ultimaZi)} | ${nr0.format(Math.round(acum.total))} | ${acum.zile} |`,
    lunaTrecuta
      ? `| Luna trecută | ${ziScurta(cuLuni(start, -1))}–${ziScurta(cuLuni(ultimaZi, -1))} | ${nr0.format(Math.round(lunaTrecuta.total))} | ${lunaTrecuta.zile} |`
      : '| Luna trecută | — | fără date încă | — |',
    anulTrecut
      ? `| Anul trecut | ${ziScurta(cuLuni(start, -12))}–${ziScurta(cuLuni(ultimaZi, -12))} | ${nr0.format(Math.round(anulTrecut.total))} | ${anulTrecut.zile} |`
      : '| Anul trecut | — | fără date încă | — |',
    tintaProRata != null
      ? `| Ținta zilelor trecute | ${ziDinLuna} din ${zileInLuna} zile | ${nr0.format(Math.round(tintaProRata))} | — |`
      : '| Ținta zilelor trecute | — | fără țintă scrisă | — |',
  ]

  // Zilele cu date diferă între ferestre: comparația nu e pe același număr de
  // zile, iar asta trebuie scris, nu ascuns în procent.
  const neegale = [lunaTrecuta?.zile, anulTrecut?.zile]
    .filter((z): z is number => z != null).some((z) => z !== acum.zile)

  return {
    value: acum.total,
    unit: 'RON',
    delta_abs,
    delta_pct,
    delta_label: lunaTrecuta ? 'vs luna trecută' : null,
    verdict: bucati.join(' · '),
    light,
    sursa: `din vânzările zilnice, ${ziScurta(start)}–${ziScurta(ultimaZi)}`,
    // Luna se adună din `revenue_net`, care e o cifră zilnică: dacă ultima zi
    // cu vânzări e de alaltăieri, totalul lunii nu e „până azi".
    invechit: invechireaZilei(ultimaZi, 'zilnic', ziDeAzi).eticheta,
    details_md: randuriDetaliu.join('\n')
      + (neegale ? '\n\nNumărul de zile cu date diferă între ferestre — diferența nu e pe aceeași bază.' : ''),
  }
}

// ---------- totul la un loc ----------

const METRICI_VANZARI = ['revenue_net', 'orders', 'avg_check', 'house_comps', 'delivery_share']

export function useVanzari(perioada: Perioada, locatie: AlegereLocatie) {
  const rapoarte = useReports()
  const metrici = useMetrici(METRICI_VANZARI)
  const tinte = useTinte()

  return useMemo(() => {
    const toate = rapoarte.data ?? []
    const zilnic = ultimulRaport(toate, 'daily')
    const saptamanal = ultimulRaport(toate, 'weekly')

    // Din ce rapoarte se caută casetele perioadei alese. Pe „Luna" nu mai e
    // o listă goală: agentul trimite zilnic un raport `monthly` al lunii în
    // curs (1 ale lunii → ieri). Până pe 11 dec 2026 aici era `null`, deci
    // toate casetele de sub „Luna" scriau „fără date încă", oricât ar fi
    // trimis agentul.
    const aleLunii = rapoarteleLuniiCurente(toate)
    const candidate = perioada === 'ieri'
      ? toate.filter((r) => r.kind === 'daily')
      : perioada === 'saptamana'
        ? toate.filter((r) => r.kind === 'weekly')
        : aleLunii
    const raport = perioada === 'ieri' ? zilnic : perioada === 'saptamana' ? saptamanal : (aleLunii[0] ?? null)

    const idCifra = locatie === 'grup' ? 'grup' : locatie === 1 ? 'astur' : 'dr'
    let cifra: CifraMare | null = null
    if (perioada === 'luna') {
      // Cifra mare a lunii rămâne calculată din vânzările zilnice, pe aceeași
      // fereastră de calendar lună de lună. Raportul lunar dă casetele de jos.
      cifra = cifraLunii(metrici.data ?? [], tinte.data ?? [], locatie)
    } else if (raport) {
      const gasit = casetaProaspata(candidate, idCifra, 'grup')
      const c = gasit?.c
      if (c && gasit) {
        cifra = {
          value: c.value, unit: c.unit,
          delta_abs: c.delta_abs ?? null, delta_pct: c.delta_pct ?? null,
          delta_label: c.delta_label ?? null,
          verdict: c.verdict, light: c.light, details_md: c.details_md,
          sursa: `din raportul ${perioada === 'ieri' ? 'zilnic' : 'săptămânal'} de ${perioadaCasetei(gasit.raport)}`,
          invechit: etichetaCasetei(gasit.raport),
        }
      }
    }

    // Tot ce mai trimite agentul pe tabul ăsta și pagina n-așază anume. Se
    // caută în TOATE rapoartele, nu doar în cele ale perioadei alese: casetele
    // de previziune (`previziune-iarna`, `costuri-fixe`, `delivery-luna`) vin
    // într-un `adhoc` pe toată luna, care nu e nici zilnic, nici săptămânal,
    // nici raportul lunii în curs — deci n-ar încăpea în nicio perioadă și nu
    // s-ar vedea niciodată. Fiecare își poartă perioada scrisă sub ea.
    const asezate = [
      ...cuSufixe([...CIFRE_VANZARI, ...SECTIUNI_VANZARI.flatMap((x) => x.casete.map((c) => c.id))]),
      ...CASETE_LIVRARE,
    ]

    return {
      toate, candidate, raport, zilnic, saptamanal, cifra,
      altele: caseteNecunoscute(toate, 'vanzari', asezate),
      metrici: metrici.data ?? [],
      tinte: tinte.data ?? [],
      seIncarca: rapoarte.isLoading || metrici.isLoading || tinte.isLoading,
    }
  }, [rapoarte.data, rapoarte.isLoading, metrici.data, metrici.isLoading, tinte.data, tinte.isLoading, perioada, locatie])
}

// ---------- seria pentru grafic ----------

export interface ZiGrafic {
  zi: string
  acum: number | null
  anTrecut: number | null
}

export function serieOptSaptamani(
  randuri: Metrica[], locatie: AlegereLocatie, ziDeAzi = azi(),
): { zile: ZiGrafic[]; notaAnTrecut: string | null } {
  const de_la = cuZile(ziDeAzi, -55)

  // Anul trecut se desenează doar dacă e aceeași firmă. Pe grup, anul trecut
  // avem doar Astur; pusă lângă grupul de acum, linia ar arăta o dublare care
  // nu s-a întâmplat. Mai bine lipsește linia decât să mintă.
  let notaAnTrecut: string | null = null
  if (locatie === 'grup') {
    const acum = locatiiCuDate(randuri, 'revenue_net', de_la, ziDeAzi)
    const atunci = locatiiCuDate(randuri, 'revenue_net', cuLuni(de_la, -12), cuLuni(ziDeAzi, -12))
    const lipsesc = [...acum].filter((l) => l != null && !atunci.has(l))
    if (lipsesc.length > 0) {
      notaAnTrecut = 'Anul trecut nu e pe aceleași locații — nu se compară pe grup.'
    }
  }

  const zile: ZiGrafic[] = []
  for (let zi = de_la; zi <= ziDeAzi; zi = cuZile(zi, 1)) {
    zile.push({
      zi,
      acum: valoareaZilei(randuri, 'revenue_net', zi, locatie),
      anTrecut: notaAnTrecut ? null : valoareaZilei(randuri, 'revenue_net', cuLuni(zi, -12), locatie),
    })
  }
  return { zile, notaAnTrecut }
}

// Ținta zilnică pentru linia punctată. Pragul de rentabilitate, unde e scris,
// e altceva decât ținta — de-aceea linia își poartă numele, nu doar valoarea.
export function tintaZilnica(
  tinte: Tinta[], locatie: AlegereLocatie, zi = azi(),
): { valoare: number; nume: string } | null {
  if (locatie !== 'grup') {
    const prag = tintaCurenta(tinte, 'revenue_net_daily_breakeven', locatie, zi)?.value
    if (prag != null) return { valoare: prag, nume: 'prag de rentabilitate pe zi' }
  }
  const lunara = tintaLunara(tinte, locatie, zi)
  if (lunara == null) return null
  const [an, luna] = zi.split('-').map(Number)
  const zileInLuna = new Date(Date.UTC(an, luna, 0)).getUTCDate()
  return { valoare: lunara / zileInLuna, nume: 'ținta zilnică (ținta lunii ÷ zile)' }
}
