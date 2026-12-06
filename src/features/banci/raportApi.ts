// Casetele agentului despre bănci, și seriile din spatele graficelor.

import { useMemo } from 'react'
import type { Caseta, Report } from '../cfo/api'
import { useReports } from '../cfo/api'
import { useMetrici, type Metrica } from '../metrici/api'
import { useAccounts, useTranzactiiCont, DATORII } from '../banca/api'
import { linieDeCredit, useCredite } from './api'
import type { SaptamanaFlux } from './GraficFlux'
import type { ZiLinie } from './GraficLinie'

export const METRICI_BANCI = ['credit_line_drawn', 'taxes_paid']

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function scurt(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

export interface CasetaCuRaport { c: Caseta; raport: Report }

// Fiecare casetă din cel mai nou raport care o conține. Casetele băncilor se
// scriu săptămânal, dar unele pot ajunge și într-un raport zilnic; legate de
// un singur raport, una proaspătă ar fi ascunsă de alta veche.
export function ceaMaiNoua(rapoarte: Report[], id: string): CasetaCuRaport | null {
  const sortate = [...rapoarte].sort((a, b) =>
    a.period_end === b.period_end
      ? (a.created_at < b.created_at ? 1 : -1)
      : (a.period_end < b.period_end ? 1 : -1))
  for (const raport of sortate) {
    const c = (raport.cards ?? []).find((x) => x.id === id)
    if (c) return { c, raport }
  }
  return null
}

// ---------- linia de credit, zi de zi ----------

export function serieLinie(randuri: Metrica[], de_la: string): ZiLinie[] {
  const zile = randuri
    .filter((m) => m.metric === 'credit_line_drawn' && m.location_id == null && m.day >= de_la)
    .sort((a, b) => (a.day < b.day ? -1 : 1))
  return zile.map((m) => {
    const taxe = randuri.find(
      (t) => t.metric === 'taxes_paid' && t.location_id == null && t.day === m.day,
    )
    return {
      zi: m.day,
      trasa: m.value,
      nota: taxe ? `taxe ${scurt(taxe.value)}` : null,
    }
  })
}

// ---------- intrări și ieșiri pe săptămâni ----------

// Lunea săptămânii în care cade ziua.
function luneaDin(zi: string): string {
  const d = new Date(`${zi}T12:00:00Z`)
  const n = d.getUTCDay()
  d.setUTCDate(d.getUTCDate() + (n === 0 ? -6 : 1 - n))
  return d.toISOString().slice(0, 10)
}

export interface Flux {
  saptamani: SaptamanaFlux[]
  trase: number
  rambursate: number
  // Transferuri între conturile firmei al căror CELĂLALT capăt nu e în tablou:
  // banii veniți din BT și BRD, cât timp băncile alea nu sunt legate. Pentru
  // tablou ei chiar intră, fiindcă încasările care i-au produs nu se văd
  // nicăieri. Când BT și BRD se leagă, capătul devine cunoscut, transferul
  // iese din grafic pe amândouă părțile, iar numărul ăsta ajunge la zero.
  transferuriCuCapatNevazut: number
}

// IBAN-urile din textul unei plăți. Sunt singurul fel în care se vede celălalt
// capăt al unui transfer intern — contraparte nu se păstrează la import, tocmai
// fiindcă e contul nostru.
function ibanuriDinText(text: string): string[] {
  return text.toUpperCase().replace(/\s/g, '').match(/RO\d{2}[A-Z0-9]{10,26}/g) ?? []
}

type TranzactieFlux = {
  amount: number; direction: string | null; booking_date: string; is_internal: boolean
  description?: string | null; counterparty?: string | null
}

// Tragerile și rambursările liniei de credit se recunosc după numărul contului
// liniei, scris în descrierea tranzacției („From account, 999919527325").
// Numărul vine din `cfo_credits.account_ref`, deci nu e ghicit după text.
function eMiscareDeLinie(t: TranzactieFlux, refLinie: string | null): boolean {
  if (!refLinie) return false
  return `${t.description ?? ''} ${t.counterparty ?? ''}`.includes(refLinie)
}

export function fluxPeSaptamani(
  tranzactii: TranzactieFlux[], refLinie: string | null = null, ibanuriProprii: string[] = [],
): Flux {
  const peSaptamana = new Map<string, SaptamanaFlux>()
  const aleNoastre = new Set(ibanuriProprii.map((i) => i.toUpperCase().replace(/\s/g, '')))
  let trase = 0
  let rambursate = 0
  let transferuriCuCapatNevazut = 0
  for (const t of tranzactii) {
    if (t.is_internal) {
      // Mutarea banilor între două conturi pe care le VEDEM amândouă nu e nici
      // încasare, nici plată: ar apărea de două ori, o dată pe fiecare cont.
      const capete = ibanuriDinText(`${t.description ?? ''} ${t.counterparty ?? ''}`)
      const celalaltEVazut = capete.length > 0 && capete.some((i) => aleNoastre.has(i))
      if (celalaltEVazut) continue
      // Celălalt capăt nu e în tablou: banii chiar intră de undeva din afara a
      // ce vedem. Rămân în grafic, și se numără ca să se poată spune de ce.
      transferuriCuCapatNevazut += 1
    }
    if (eMiscareDeLinie(t, refLinie)) {
      // Banii din linie nu sunt o încasare, iar rambursarea nu e o cheltuială:
      // numărate la un loc cu restul, ar dubla și intrările, și ieșirile.
      const intra = t.direction ? t.direction === 'in' : t.amount > 0
      if (intra) trase += Math.abs(t.amount)
      else rambursate += Math.abs(t.amount)
      continue
    }
    const luni = luneaDin(t.booking_date)
    const s = peSaptamana.get(luni) ?? { luni, intrari: 0, iesiri: 0 }
    // Sumele sunt pozitive în ambele sensuri; direcția o dă `direction`
    // („in" / „out"). Fără ea, rămâne semnul sumei.
    const intrare = t.direction ? t.direction === 'in' : t.amount > 0
    if (intrare) s.intrari += Math.abs(t.amount)
    else s.iesiri += Math.abs(t.amount)
    peSaptamana.set(luni, s)
  }
  return {
    saptamani: [...peSaptamana.values()].sort((a, b) => (a.luni < b.luni ? -1 : 1)),
    trase,
    rambursate,
    transferuriCuCapatNevazut,
  }
}

// ---------- totul la un loc ----------

export function useRaportBanci(zile = 56) {
  const rapoarte = useReports()
  const metrici = useMetrici(METRICI_BANCI)
  const conturi = useAccounts()
  const credite = useCredite()

  // Doar conturile curente: pe un cont de credit, „intrat" și „ieșit"
  // înseamnă altceva, iar amestecate cu restul n-ar mai spune nimic.
  const idConturi = (conturi.data ?? [])
    .filter((a) => !DATORII.includes(a.account_type))
    .map((a) => a.id)
  const tranzactii = useTranzactiiCont(idConturi, zile)

  return useMemo(() => {
    const toate = rapoarte.data ?? []
    const de_la = new Date(Date.now() - zile * 86_400_000).toISOString().slice(0, 10)
    const linia = linieDeCredit((credite.data ?? []).filter((c) => c.bank === 'ING'))
    const flux = fluxPeSaptamani(
      tranzactii.data ?? [],
      linia?.account_ref ?? null,
      (conturi.data ?? []).map((a) => a.iban).filter((i): i is string => !!i),
    )
    return {
      linia,
      fonduri: ceaMaiNoua(toate, 'banci-fonduri'),
      linie: ceaMaiNoua(toate, 'banci-linie'),
      casetaFlux: ceaMaiNoua(toate, 'banci-flux'),
      taxe: ceaMaiNoua(toate, 'banci-taxe'),
      card: ceaMaiNoua(toate, 'banci-card'),
      deClarificat: ceaMaiNoua(toate, 'banci-de-clarificat'),
      serie: serieLinie(metrici.data ?? [], de_la),
      flux,
      seIncarca: rapoarte.isLoading || metrici.isLoading || credite.isLoading,
    }
  }, [rapoarte.data, rapoarte.isLoading, metrici.data, metrici.isLoading,
      credite.data, credite.isLoading, conturi.data, tranzactii.data, zile])
}
