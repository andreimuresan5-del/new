// Meniul zilei: ce raport se citește, și ce se calculează.
//
// Aceeași regulă ca la Vânzări: perioada alege SURSA. „Săptămâna" vine din
// ultimul raport de meniul zilei; „Luna" se calculează din cifrele zilnice.
// Rapoartele vechi (mz-grup / mz-astur / mz-dr / mz-feluri-slabe) rămân
// întregi în Rapoarte — pagina asta citește doar formatul nou, cu `mz-total`.

import { useMemo } from 'react'
import type { Report } from '../cfo/api'
import type { CifraMare } from '../cfo/bucati'
import { useReports } from '../cfo/api'
import { etichetaCasetei } from '../cfo/invechire'
import {
  casetaProaspata, perioadaCasetei, rapoarteleLuniiCurente,
} from '../cfo/caseteProaspete'
import {
  azi, cuZile, inceputDeLuna, useMetrici, valoareaZilei, type Metrica,
} from '../metrici/api'

export type PerioadaMz = 'saptamana' | 'luna'
export type AlegereLocatie = 'grup' | 1 | 2

export const PERIOADE_MZ: { cheie: PerioadaMz; nume: string }[] = [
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

// Aceeași formă ca pe celelalte pagini — era copiată aici, iar copia a rămas
// fără câmpul de învechire când el s-a adăugat în original. Acum e una singură.
export type { CifraMare }

export const METRICI_MZ = ['mz_count', 'mz_revenue', 'mz_profit', 'mz_margin']

// ---------- sărbători legale ----------

// Paștele ortodox, algoritmul lui Meeus pe calendarul iulian, plus cele 13 zile
// de decalaj. Calculat, nu scris de mână: o listă de date bătută în cod
// îmbătrânește fără ca nimeni să observe, și atunci o zi de sărbătoare apare
// drept o zi proastă de vânzări.
function pasteOrtodox(an: number): Date {
  const a = an % 4
  const b = an % 7
  const c = an % 19
  const d = (19 * c + 15) % 30
  const e = (2 * a + 4 * b - d + 34) % 7
  const luna = Math.floor((d + e + 114) / 31)
  const zi = ((d + e + 114) % 31) + 1
  const iulian = Date.UTC(an, luna - 1, zi)
  return new Date(iulian + 13 * 86_400_000)
}

function ziDinData(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

// Zilele cu dată fixă. `MM-DD`, ca să țină pentru orice an.
const FIXE: Record<string, string> = {
  '01-01': 'Anul Nou',
  '01-02': 'Anul Nou',
  '01-06': 'Bobotează',
  '01-07': 'Sf. Ioan',
  '01-24': 'Unirea',
  '05-01': '1 Mai',
  '06-01': 'Ziua Copilului',
  '08-15': 'Adormirea Maicii Domnului',
  '11-30': 'Sf. Andrei',
  '12-01': 'Ziua Națională',
  '12-25': 'Crăciun',
  '12-26': 'Crăciun',
}

export function sarbatoare(zi: string): string | null {
  const fixa = FIXE[zi.slice(5)]
  if (fixa) return fixa

  const an = Number(zi.slice(0, 4))
  const p = pasteOrtodox(an)
  const laZile = (n: number) => ziDinData(new Date(p.getTime() + n * 86_400_000))
  const mobile: Record<string, string> = {
    [laZile(-2)]: 'Vinerea Mare',
    [laZile(0)]: 'Paște',
    [laZile(1)]: 'Paște',
    [laZile(49)]: 'Rusalii',
    [laZile(50)]: 'Rusalii',
  }
  return mobile[zi] ?? null
}

// ---------- raportul de meniul zilei ----------

// Formatul nou se recunoaște după caseta `mz-total`. Un raport vechi, cu
// `mz-grup`, n-are ce căuta aici: cifrele lui înseamnă altceva, iar pagina ar
// arăta o cifră plauzibilă din alt calcul.
export function esteRaportMz(r: Report): boolean {
  return (r.cards ?? []).some((c) => c.id === 'mz-total' || c.id.startsWith('mz-total-'))
}

export function ultimulRaportMz(rapoarte: Report[]): Report | null {
  return rapoarte.find(esteRaportMz) ?? null
}

// `casetaLocatiei` a dispărut pe 11 dec 2026: căuta într-UN raport ales o
// dată pentru tot tabul, deci o casetă lipsă din raportul cel mai nou se
// pierdea, chiar dacă unul de dinainte o avea. Vezi `casetaProaspata` din
// `../cfo/caseteProaspete`. Rapoartele de meniul zilei se recunosc tot după
// `mz-total`, prin `rapoarteMz`.

/** Doar rapoartele în formatul nou de meniul zilei. */
export function rapoarteMz(rapoarte: Report[]): Report[] {
  return rapoarte.filter(esteRaportMz)
}

// ---------- luna, din cifrele zilnice ----------

function eZiLucratoare(zi: string): boolean {
  const z = new Date(`${zi}T12:00:00Z`).getUTCDay()
  return z >= 1 && z <= 5
}

function cuLuni(zi: string, n: number): string {
  const [an, luna, z] = zi.split('-').map(Number)
  const d = new Date(Date.UTC(an, luna - 1 + n, 1))
  const ultima = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(z, ultima)).padStart(2, '0')}`
}

// Zilele lucrătoare ale unei luni, în ordine. Sărbătorile legale rămân în
// listă: meniul zilei se poate vinde și atunci, iar dacă nu s-a vândut, lipsa
// se vede ca zi fără date, nu ca zero.
function zileLucratoareDinLuna(prima: string): string[] {
  const zile: string[] = []
  const [an, luna] = prima.split('-').map(Number)
  const nrZile = new Date(Date.UTC(an, luna, 0)).getUTCDate()
  for (let i = 1; i <= nrZile; i++) {
    const zi = `${prima.slice(0, 7)}-${String(i).padStart(2, '0')}`
    if (eZiLucratoare(zi)) zile.push(zi)
  }
  return zile
}

function sumaPeZile(
  randuri: Metrica[], metric: string, zile: string[], locatie: AlegereLocatie,
): { total: number; zile: number } | null {
  let total = 0
  let cu = 0
  for (const zi of zile) {
    const v = valoareaZilei(randuri, metric, zi, locatie)
    if (v == null) continue
    total += v
    cu += 1
  }
  return cu === 0 ? null : { total, zile: cu }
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

export function cifraLuniiMz(
  randuri: Metrica[], locatie: AlegereLocatie, ziDeAzi = azi(),
): CifraMare {
  const gol = (verdict: string): CifraMare => ({
    value: null, unit: 'RON', delta_abs: null, delta_pct: null, delta_label: null,
    verdict, light: null, sursa: 'din cifrele zilnice de meniul zilei',
  })

  const start = inceputDeLuna(ziDeAzi)
  const lucratoare = zileLucratoareDinLuna(start).filter((z) => z <= ziDeAzi)
  const cuDate = lucratoare.filter((z) => valoareaZilei(randuri, 'mz_revenue', z, locatie) != null
    || valoareaZilei(randuri, 'mz_count', z, locatie) != null)
  if (cuDate.length === 0) return gol('fără date încă')

  // Aceleași zile lucrătoare din luna trecută: primele atâtea câte au trecut
  // luna asta. Nu aceleași date de calendar — 1 decembrie e luni, 1 noiembrie
  // duminică, și comparația ar aluneca cu o zi.
  const lucratoareTrecute = zileLucratoareDinLuna(cuLuni(start, -1)).slice(0, lucratoare.length)

  const venit = sumaPeZile(randuri, 'mz_revenue', lucratoare, locatie)
  const venitTrecut = sumaPeZile(randuri, 'mz_revenue', lucratoareTrecute, locatie)
  const bucati = sumaPeZile(randuri, 'mz_count', lucratoare, locatie)
  const profit = sumaPeZile(randuri, 'mz_profit', lucratoare, locatie)

  // Marja pe lună nu e media marjelor zilnice: e profitul pe venit.
  const marja = venit && profit && venit.total !== 0
    ? (profit.total / venit.total) * 100 : null

  // Cifra mare e venitul; fără el, numărul de porții — ca să nu rămână pagina
  // goală când agentul trimite doar bucăți.
  const peVenit = venit != null
  const value = peVenit ? venit!.total : bucati?.total ?? null
  if (value == null) return gol('fără date încă')

  const trecut = peVenit ? venitTrecut : sumaPeZile(randuri, 'mz_count', lucratoareTrecute, locatie)
  const delta_abs = trecut ? value - trecut.total : null
  const delta_pct = trecut && trecut.total !== 0 ? ((value - trecut.total) / trecut.total) * 100 : null

  const spuse: string[] = []
  if (bucati) spuse.push(`${nr0.format(Math.round(bucati.total))} porții în ${bucati.zile} ${bucati.zile === 1 ? 'zi' : 'zile'}`)
  if (profit) spuse.push(`${lei(profit.total)} lei profit`)
  if (marja != null) spuse.push(`marjă ${nr1.format(marja).replace(',0', '')}%`)
  if (spuse.length === 0) spuse.push('fără profit și marjă raportate')

  const detaliu = [
    '| | Zile lucrătoare | Porții | Venit | Profit |',
    '|---|---|---|---|---|',
    `| Luna asta | ${ziScurta(lucratoare[0])}–${ziScurta(lucratoare[lucratoare.length - 1])} | ${bucati ? nr0.format(Math.round(bucati.total)) : '—'} | ${venit ? nr0.format(Math.round(venit.total)) : '—'} | ${profit ? nr0.format(Math.round(profit.total)) : '—'} |`,
    lucratoareTrecute.length
      ? `| Luna trecută | ${ziScurta(lucratoareTrecute[0])}–${ziScurta(lucratoareTrecute[lucratoareTrecute.length - 1])} | ${sumaPeZile(randuri, 'mz_count', lucratoareTrecute, locatie) ? nr0.format(Math.round(sumaPeZile(randuri, 'mz_count', lucratoareTrecute, locatie)!.total)) : '—'} | ${venitTrecut ? nr0.format(Math.round(venitTrecut.total)) : '—'} | ${sumaPeZile(randuri, 'mz_profit', lucratoareTrecute, locatie) ? nr0.format(Math.round(sumaPeZile(randuri, 'mz_profit', lucratoareTrecute, locatie)!.total)) : '—'} |`
      : '| Luna trecută | — | — | — | — |',
  ].join('\n')

  const neegale = trecut != null && venit != null && trecut.zile !== (peVenit ? venit.zile : bucati?.zile)

  return {
    value,
    unit: peVenit ? 'RON' : 'count',
    delta_abs,
    delta_pct,
    delta_label: trecut ? 'vs luna trecută' : null,
    verdict: spuse.join(' · '),
    light: null,
    sursa: `din cifrele zilnice, zilele lucrătoare ${ziScurta(lucratoare[0])}–${ziScurta(lucratoare[lucratoare.length - 1])}`,
    details_md: detaliu
      + (neegale ? '\n\nNumărul de zile cu date diferă între luni — diferența nu e pe aceeași bază.' : ''),
  }
}

// ---------- graficul: două săptămâni, L–V ----------

export interface ZiMz {
  zi: string
  ziTrecuta: string
  nume: string
  sarbatoare: string | null
  sarbatoareTrecuta: string | null
  acum: number | null
  anterior: number | null
  marjaAcum: number | null
  marjaAnterior: number | null
}

const NUME_ZI = ['luni', 'marți', 'miercuri', 'joi', 'vineri']

// Lunea săptămânii în care cade ziua dată.
function luneaDin(zi: string): string {
  const d = new Date(`${zi}T12:00:00Z`).getUTCDay()
  return cuZile(zi, d === 0 ? -6 : 1 - d)
}

export function douaSaptamani(
  randuri: Metrica[], locatie: AlegereLocatie, ziDeAzi = azi(),
): ZiMz[] {
  const luni = luneaDin(ziDeAzi)
  return NUME_ZI.map((nume, i) => {
    const zi = cuZile(luni, i)
    const ziTrecuta = cuZile(zi, -7)
    return {
      zi, ziTrecuta, nume,
      sarbatoare: sarbatoare(zi),
      sarbatoareTrecuta: sarbatoare(ziTrecuta),
      acum: valoareaZilei(randuri, 'mz_count', zi, locatie),
      anterior: valoareaZilei(randuri, 'mz_count', ziTrecuta, locatie),
      marjaAcum: valoareaZilei(randuri, 'mz_margin', zi, locatie),
      marjaAnterior: valoareaZilei(randuri, 'mz_margin', ziTrecuta, locatie),
    }
  })
}

// ---------- totul la un loc ----------

export function useMeniulZilei(perioada: PerioadaMz, locatie: AlegereLocatie) {
  const rapoarte = useReports()
  const metrici = useMetrici(METRICI_MZ)

  return useMemo(() => {
    const toate = rapoarte.data ?? []

    // Pe „Luna" se citește raportul `monthly` al lunii în curs; pe
    // „Săptămâna", rapoartele de meniul zilei. Până pe 11 dec 2026 pe lună nu
    // se citea niciun raport, deci casetele de jos scriau mereu „fără date
    // încă", oricât ar fi trimis agentul.
    const aleLunii = rapoarteleLuniiCurente(toate)
    const candidate = perioada === 'luna' ? aleLunii : rapoarteMz(toate)
    const raport = perioada === 'luna' ? (aleLunii[0] ?? null) : ultimulRaportMz(toate)

    let cifra: CifraMare | null = null
    if (perioada === 'luna') {
      cifra = cifraLuniiMz(metrici.data ?? [], locatie)
    } else {
      const gasit = casetaProaspata(candidate, 'mz-total', locatie)
      const c = gasit?.c
      if (c && gasit) {
        cifra = {
          value: c.value, unit: c.unit,
          delta_abs: c.delta_abs ?? null, delta_pct: c.delta_pct ?? null,
          delta_label: c.delta_label ?? null,
          verdict: c.verdict, light: c.light, details_md: c.details_md,
          sursa: `din raportul de meniul zilei, ${perioadaCasetei(gasit.raport)}`,
          invechit: etichetaCasetei(gasit.raport),
        }
      }
    }

    // Întrebările care se sprijină pe casetele de meniul zilei.
    const intrebari = (raport?.decisions ?? []).filter((i) => (i.card_id ?? '').startsWith('mz-'))

    return {
      candidate, raport, cifra, intrebari,
      metrici: metrici.data ?? [],
      seIncarca: rapoarte.isLoading || metrici.isLoading,
    }
  }, [rapoarte.data, rapoarte.isLoading, metrici.data, metrici.isLoading, perioada, locatie])
}
