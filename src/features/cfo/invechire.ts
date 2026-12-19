// Când o cifră nu mai e de azi, și cum se scrie asta.
//
// Problema pe care o rezolvă: o casetă arată la fel indiferent dacă vine din
// raportul de azi-dimineață sau din cel de acum nouă zile. Perioada scrisă sub
// ea („săpt. 30.11–06.12") spune ADEVĂRUL, dar numai pentru cine face scăderea
// în cap, în fiecare dimineață, pentru fiecare casetă. Nimeni nu face asta.
// Deci o cifră veche se citește ca fiind curentă, iar o decizie luată pe ea e
// luată pe lumea de acum nouă zile.
//
// Pragurile sunt pe RITMUL cifrei, nu pe vechimea ei absolută: un raport
// săptămânal de acum șase zile e normal, unul zilnic de acum șase zile nu e.
//
// Modul pur, fără React și fără Supabase: îl folosesc și paginile, și
// `/api/agent/status`, ca agentul să vadă exact ce vede omul.

/** Ritmul în care vine cifra. De el atârnă pragul. */
export type Cadenta = 'zilnic' | 'saptamanal' | 'lunar' | 'lunar-in-curs' | 'incheiat'

// Peste atâtea zile de la sfârșitul perioadei, cifra e învechită.
//
// Zilnic 2: raportul de ieri vine azi dimineață, deci o zi de întârziere e
// normală; două înseamnă că dimineața de azi a sărit.
// Săptămânal 9: raportul de luni acoperă până duminică, deci duminica trecută
// e la 8 zile distanță marțea următoare. Peste 9 lipsește un luni.
// Luna în curs: vine tot zilnic, deci același prag ca la zilnic.
// Lunar 35: o cifră scrisă o dată pe lună (costurile fixe, pragul de
// rentabilitate) e normal să stea o lună întreagă; abia peste 35 de zile
// înseamnă că s-a sărit o lună.
export const PRAGURI: Record<Exclude<Cadenta, 'incheiat'>, number> = {
  zilnic: 2,
  saptamanal: 9,
  lunar: 35,
  'lunar-in-curs': 2,
}

export interface PerioadaRaport {
  kind: 'daily' | 'weekly' | 'monthly' | 'adhoc'
  period_start: string
  period_end: string
}

/** Câte zile au trecut de la `pana_la` până la `azi`. Negativ devine 0. */
export function zileVechime(pana_la: string, azi: string): number {
  const d = Math.round(
    (Date.parse(`${azi}T00:00:00Z`) - Date.parse(`${pana_la}T00:00:00Z`)) / 86_400_000,
  )
  return Number.isFinite(d) ? Math.max(0, d) : 0
}

/** Ultima zi a lunii lui `zi` (YYYY-MM-DD), ca număr. */
function ultimaZiALunii(zi: string): number {
  const [an, luna] = zi.split('-').map(Number)
  return new Date(Date.UTC(an, luna, 0)).getUTCDate()
}

// Ritmul unui raport, dedus din perioada lui — nu din `kind` singur.
//
// `kind` nu ajunge: agentul trimite și `adhoc`-uri zilnice (așa vin casetele de
// stoc), iar un `monthly` poate fi ori luna în curs, ori închiderea lunii
// trecute. Un raport încheiat (luna trecută, o perioadă oarecare) NU se
// învechește: e ultimul cuvânt despre perioada aia, nu o fotografie care
// trebuia reîmprospătată.
export function cadentaRaportului(r: PerioadaRaport): Cadenta {
  if (r.period_start === r.period_end) return 'zilnic'

  const zile = Math.round(
    (Date.parse(`${r.period_end}T00:00:00Z`) - Date.parse(`${r.period_start}T00:00:00Z`)) / 86_400_000,
  ) + 1
  if (zile >= 6 && zile <= 8) return 'saptamanal'

  // Luna în curs: începe pe 1, se termină în aceeași lună, înainte de ultima ei
  // zi. Aceeași regulă ca la eticheta „luna până la" din `caseteProaspete.ts`.
  if (
    r.kind === 'monthly'
    && r.period_start.endsWith('-01')
    && r.period_start.slice(0, 7) === r.period_end.slice(0, 7)
    && Number(r.period_end.slice(8, 10)) < ultimaZiALunii(r.period_start)
  ) return 'lunar-in-curs'

  return 'incheiat'
}

export interface Invechire {
  invechit: boolean
  zile: number
  cadenta: Cadenta
  /** Ce se scrie sub cifră, sau null când cifra e la zi. */
  eticheta: string | null
}

const zs = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`

/** Învechirea unei zile, cu ritmul spus de cine cheamă (metrici). */
export function invechireaZilei(zi: string, cadenta: Cadenta, azi: string): Invechire {
  const zile = zileVechime(zi, azi)
  if (cadenta === 'incheiat') return { invechit: false, zile, cadenta, eticheta: null }
  const invechit = zile > PRAGURI[cadenta]
  return {
    invechit, zile, cadenta,
    eticheta: invechit ? `învechit, ultima actualizare ${zs(zi)}` : null,
  }
}

/** Învechirea unei casete, după raportul din care vine. */
export function invechirea(r: PerioadaRaport, azi: string): Invechire {
  return invechireaZilei(r.period_end, cadentaRaportului(r), azi)
}

// Eticheta de sub o casetă, direct din raportul ei. Scurtătura pe care o
// cheamă paginile, ca niciuna să nu-și calculeze singură pragul.
export function etichetaCasetei(r: PerioadaRaport, acum = new Date()): string | null {
  return invechirea(r, ziDeAzi(acum)).eticheta
}

/** Ziua de azi la București, ca YYYY-MM-DD. */
export function ziDeAzi(acum = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(acum)
}
