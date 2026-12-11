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

import type { Caseta, Report } from './api'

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
// `doarFelul` restrânge căutarea la un fel de raport. În tabul Vânzări asta e
// obligatoriu: acolo perioada aleasă de om ALEGE sursa, iar o casetă scrisă
// într-un raport zilnic n-are voie să apară sub „Săptămâna". Un „−8,9% vs
// sâmbăta trecută" citit sub titlul „Luna" e o minciună pe care n-o prinde
// nimeni la timp. Restul taburilor n-au felul fixat și caută peste tot.
export function casetaProaspata(
  rapoarte: Report[], id: string, locatie: AlegereLocatie,
  doarFelul?: Report['kind'],
): CasetaProaspata | null {
  const candidate = doarFelul ? rapoarte.filter((r) => r.kind === doarFelul) : rapoarte
  for (const raport of dupaProspetime(candidate)) {
    const g = casetaDinRaport(raport, id, locatie)
    if (g) return { ...g, raport }
  }
  return null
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
  if (zile >= 28 && zile <= 31) return `luna ${zi(de_la)}–${zi(pana_la)}`
  return `${zi(de_la)}–${zi(pana_la)}`
}
