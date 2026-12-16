// Care raport dă fiecare casetă, și din ce perioadă e.
//
// Regula veche era: alege UN raport pentru tot tabul, apoi caută casetele în
// el. Asta pică de fiecare dată când un tab amestecă ritmuri. În tabul Stocuri
// raportul se alegea după `stocuri-gestiuni*`, care vine zilnic; „Intrări vs
// vânzări" și „Food cost" vin numai săptămânal, deci se căutau într-un raport
// în care nu existau și ieșeau goale, deși cifrele erau scrise.
//
// Regula nouă: fiecare casetă se caută pe cont propriu, în cel mai recent
// raport care o conține, pe locația cerută. O casetă nu mai dispare fiindcă
// între timp a venit un raport mai nou care n-o are. Pentru că asta înseamnă
// că două casete alăturate pot fi din perioade diferite, fiecare își poartă
// perioada scrisă sub ea.

import type { Caseta, Report, TabCaseta } from './api'

export type AlegereLocatie = 'grup' | 1 | 2

export interface CasetaProaspata {
  c: Caseta
  raport: Report
  /** S-a cerut o locație, dar caseta găsită e pe grup. */
  peGrup: boolean
}

/** Cele mai noi întâi: după perioada acoperită, apoi după când au fost scrise. */
export function dupaProspetime(rapoarte: Report[]): Report[] {
  return [...rapoarte].sort((a, b) =>
    a.period_end === b.period_end
      ? (a.created_at < b.created_at ? 1 : -1)
      : (a.period_end < b.period_end ? 1 : -1))
}

/** Caseta dintr-UN raport, cu precăderea obișnuită pe locație. */
export function casetaDinRaport(
  raport: Report, id: string, locatie: AlegereLocatie,
): { c: Caseta; peGrup: boolean } | null {
  const toate = raport.cards ?? []
  if (locatie === 'grup') {
    const g = toate.find((c) => c.id === id && c.location_id == null)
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

// Caseta, din cel mai recent raport care o conține pentru locația cerută.
//
// Cine cheamă hotărăște din CE rapoarte se caută. În tabul Vânzări lista e
// restrânsă la felul perioadei alese: o casetă scrisă într-un raport zilnic
// n-are voie să apară sub „Săptămâna". Un „−8,9% vs sâmbăta trecută" citit
// sub titlul „Luna" e o minciună pe care n-o prinde nimeni la timp.
export function casetaProaspata(
  rapoarte: Report[], id: string, locatie: AlegereLocatie,
): CasetaProaspata | null {
  for (const raport of dupaProspetime(rapoarte)) {
    const g = casetaDinRaport(raport, id, locatie)
    if (g) return { ...g, raport }
  }
  return null
}

// ---------- rapoartele lunii în curs ----------

/** Prima zi a lunii în care suntem, ora României, ca YYYY-MM-DD. */
export function inceputulLunii(acum = new Date()): string {
  const azi = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(acum)
  return `${azi.slice(0, 7)}-01`
}

// Rapoartele lunare ALE LUNII ÎN CURS, cele mai noi întâi.
//
// Filtrul e pe `period_start`, nu pe fel: raportul de închidere al lunii
// trecute e tot `monthly`, dar începe pe 1 ale lunii trecute, deci cade de la
// sine. Altfel, pe 1 ale lunii, închiderea lunii trecute — scrisă chiar atunci,
// deci cea mai nouă — ar fi apărut ca „luna curentă". În tabul Rapoarte, la
// „Lunar", rămân vizibile amândouă: acolo nu se filtrează nimic.
export function rapoarteleLuniiCurente(rapoarte: Report[], acum = new Date()): Report[] {
  const intai = inceputulLunii(acum)
  return dupaProspetime(rapoarte.filter(
    (r) => r.kind === 'monthly' && r.period_start === intai,
  ))
}

// ---------- din ce perioadă e caseta ----------

const zi = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`

function ziuaDe(deplasare: number): string {
  const d = new Date()
  d.setDate(d.getDate() + deplasare)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
}

// Scris pentru om, nu pentru calendar: „ieri, 10.12" spune mai mult decât
// „10.12 – 10.12", iar „săpt. 30.11–6.12" spune de ce cifra de lângă ea e
// alta decât cea de azi.
export function perioadaCasetei(raport: Report): string {
  const { period_start: de_la, period_end: pana_la } = raport
  if (de_la === pana_la) {
    if (pana_la === ziuaDe(0)) return `azi, ${zi(pana_la)}`
    if (pana_la === ziuaDe(-1)) return `ieri, ${zi(pana_la)}`
    return zi(pana_la)
  }
  const zile = Math.round(
    (Date.parse(`${pana_la}T00:00:00Z`) - Date.parse(`${de_la}T00:00:00Z`)) / 86_400_000,
  ) + 1
  if (zile >= 6 && zile <= 8) return `săpt. ${zi(de_la)}–${zi(pana_la)}`
  if (lunaInCurs(raport)) return `luna până la ${zi(pana_la)}`
  if (zile >= 28 && zile <= 31) return `luna ${zi(de_la)}–${zi(pana_la)}`
  return `${zi(de_la)}–${zi(pana_la)}`
}

// O lună începută, nu una închisă: raport `monthly` care pornește pe 1, se
// oprește în aceeași lună și nu ajunge la ultima ei zi. Închiderea lunii ia
// cealaltă ramură. Felul contează: un `adhoc` de trei zile care începe tot pe
// 1 nu e „luna până la", ci exact cele trei zile.
function lunaInCurs(raport: Report): boolean {
  const { kind, period_start: de_la, period_end: pana_la } = raport
  if (kind !== 'monthly') return false
  if (!de_la.endsWith('-01')) return false
  if (de_la.slice(0, 7) !== pana_la.slice(0, 7)) return false
  const [an, luna] = de_la.split('-').map(Number)
  const ultima = new Date(Date.UTC(an, luna, 0)).getUTCDate()
  return Number(pana_la.slice(8, 10)) < ultima
}

/** Fraza întreagă de sub casete: „din raportul lunii până la 13.12". */
export function sursaRaportului(raport: Report): string {
  if (lunaInCurs(raport)) return `din raportul lunii până la ${zi(raport.period_end)}`
  return `din raportul de ${perioadaCasetei(raport)}`
}

// ---------- casetele unui tab, inclusiv cele pe care nu le știm ----------

// Agentul scrie `tab` pe casetă; când lipsește, se deduce din prefixul id-ului.
// Un tab greșit ar muta caseta în alt ecran, deci se ia ce spune agentul și
// abia apoi se ghicește.
const PREFIXE: { prefix: string; tab: TabCaseta }[] = [
  { prefix: 'vz-', tab: 'vanzari' },
  { prefix: 'mz-', tab: 'meniul-zilei' },
  { prefix: 'stocuri-', tab: 'stocuri' },
  { prefix: 'banci-', tab: 'banci' },
  { prefix: 'furnizori', tab: 'furnizori' },
]

export function tabulCasetei(c: Caseta): TabCaseta | null {
  if (c.tab) return c.tab
  return PREFIXE.find((p) => c.id.startsWith(p.prefix))?.tab ?? null
}

// Casetele unui tab pe care pagina NU le așază ea însăși.
//
// Fără asta, o casetă nouă trimisă de agent se pierde în tăcere: pagina
// citește o listă fixă de id-uri, iar ce nu e în ea nu se vede nicăieri. Așa
// s-au pierdut `furnizori-termene-convenite` și `furnizori-vechime` până pe
// 16 dec 2026. Acum ce nu e cunoscut apare la coadă, în ordinea primită, cu
// raportul din care vine.
//
// Se merge raport cu raport, de la cel mai nou: un id se ia o singură dată,
// din primul raport care îl are.
export function caseteNecunoscute(
  rapoarte: Report[], tab: TabCaseta, cunoscute: Iterable<string>,
): CasetaProaspata[] {
  const sarite = new Set(cunoscute)
  const iesite: CasetaProaspata[] = []
  for (const raport of dupaProspetime(rapoarte)) {
    for (const c of raport.cards ?? []) {
      if (sarite.has(c.id)) continue
      if (tabulCasetei(c) !== tab) continue
      sarite.add(c.id)
      iesite.push({ c, raport, peGrup: false })
    }
  }
  return iesite
}
