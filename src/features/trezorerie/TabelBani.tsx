// Unde sunt banii firmei, într-un singur tabel.
//
// Avansurile stau sub linie, nu în total: sunt bani ieșiți din casă pentru care
// încă nu există chitanță. Puși la un loc cu numerarul, tabelul ar arăta mai
// mulți bani decât are firma.

import { Link } from 'react-router-dom'
import { DATORII, useAccounts, useInstitutions } from '../banca/api'
import { scurtRon } from '../cfo/Casete'
import { ultima, useMetrici } from '../metrici/api'
import { METRICI_FOLOSITE } from '../taburi/config'

const LOCATII: { id: number; nume: string }[] = [
  { id: 1, nume: 'Astur' },
  { id: 2, nume: 'Drunken Rat' },
]

// Băncile pe care le așteptăm. Una care nu e în baza de date nu „lipsește" —
// e nelegată, și asta trebuie să se vadă: altfel lichiditatea pare completă.
const BANCI_ASTEPTATE = ['ING', 'BT', 'BRD', 'ProCredit']

function lei(v: number | null): string {
  return v == null ? '—' : `${scurtRon(v)} lei`
}

function Celula({ children, tare }: { children: React.ReactNode; tare?: boolean }) {
  return (
    <td className={`cifre whitespace-nowrap px-3 py-2.5 text-right ${tare ? 'font-semibold' : ''}`}>
      {children}
    </td>
  )
}

export function TabelBani() {
  const institutii = useInstitutions()
  const conturi = useAccounts()
  const metrici = useMetrici(METRICI_FOLOSITE)

  const m = metrici.data ?? []
  const listaConturi = (conturi.data ?? []).filter(
    (a) => a.currency === 'RON' && !DATORII.includes(a.account_type),
  )
  const banca = listaConturi
    .filter((a) => a.include_in_total)
    .reduce((s, a) => s + (a.current_balance ?? 0), 0)

  const casa = LOCATII.map((l) => ultima(m, 'cash_on_hand', l.id)?.valoare ?? null)
  const avansuri = LOCATII.map((l) => ultima(m, 'advances_balance', l.id)?.valoare ?? null)

  // Dacă agentul a trimis cifra doar pe grup (cum face acum pentru avansuri,
  // pentru că registrul 542 nu e împărțit pe locații), ea apare la Total, nu se
  // pierde. Coloanele pe locații rămân goale, ca să se vadă că n-o avem acolo.
  const total = (peLocatii: (number | null)[], metric: string) => {
    if (peLocatii.some((x) => x != null)) {
      return peLocatii.reduce((s: number, x) => s + (x ?? 0), 0)
    }
    return ultima(m, metric, null)?.valoare ?? null
  }

  const casaTotal = total(casa, 'cash_on_hand')
  const avansuriTotal = total(avansuri, 'advances_balance')
  const disponibil = banca + (casaTotal ?? 0)

  const numeleBancilorLegate = new Set((institutii.data ?? []).map((i) => i.name.toUpperCase()))
  const nelegate = BANCI_ASTEPTATE.filter(
    (b) => ![...numeleBancilorLegate].some((n) => n.includes(b.toUpperCase())),
  )

  return (
    <section className="mb-7">
      <div className="overflow-x-auto rounded-[14px] border border-[var(--linie)] bg-[var(--card)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--linie)] text-[var(--text-2)]">
              <th className="px-3 py-2.5 text-left text-[13px] font-medium">Unde</th>
              {LOCATII.map((l) => (
                <th key={l.id} className="px-3 py-2.5 text-right text-[13px] font-medium">{l.nume}</th>
              ))}
              <th className="px-3 py-2.5 text-right text-[13px] font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {/* Banca e a firmei, nu a unei locații. */}
            <tr className="border-b border-[var(--linie)]">
              <td className="px-3 py-2.5">
                <span className="font-medium">Bancă</span>
                <span className="ml-2 text-[var(--text-3)]">pe firmă</span>
              </td>
              <td colSpan={LOCATII.length} className="px-3 py-2.5 text-right text-[var(--text-3)]">—</td>
              <Celula tare>{lei(banca)}</Celula>
            </tr>

            {listaConturi.map((a) => (
              <tr key={a.id} className="border-b border-[var(--linie)] text-[var(--text-2)]">
                <td className="py-1.5 pl-7 pr-3">{a.name}</td>
                <td colSpan={LOCATII.length} />
                <Celula>{lei(a.current_balance)}</Celula>
              </tr>
            ))}
            {nelegate.map((b) => (
              <tr key={b} className="border-b border-[var(--linie)] text-[var(--text-3)]">
                <td className="py-1.5 pl-7 pr-3">{b}</td>
                <td colSpan={LOCATII.length} />
                <td className="whitespace-nowrap px-3 py-1.5 text-right italic">nelegat</td>
              </tr>
            ))}

            <tr className="border-b border-[var(--linie)]">
              <td className="px-3 py-2.5">
                <Link to="/registru/casa" className="font-medium underline underline-offset-4">Casă</Link>
              </td>
              {LOCATII.map((l, i) => (
                <Celula key={l.id}>
                  <Link to={`/registru/casa?locatie=${l.id}`} className="underline underline-offset-4">
                    {lei(casa[i])}
                  </Link>
                </Celula>
              ))}
              <Celula tare>{lei(casaTotal)}</Celula>
            </tr>

            <tr className="border-b-2 border-[var(--linie-tare)] bg-black/[0.02]">
              <td className="px-3 py-2.5 font-semibold">Total disponibil</td>
              <td colSpan={LOCATII.length} />
              <Celula tare>{lei(disponibil)}</Celula>
            </tr>

            <tr>
              <td className="px-3 py-2.5">
                <Link to="/registru/avansuri" className="font-medium underline underline-offset-4">Avansuri</Link>
                <span className="ml-2 text-[var(--text-3)]">de justificat</span>
              </td>
              {LOCATII.map((l, i) => (
                <Celula key={l.id}>
                  <Link to={`/registru/avansuri?locatie=${l.id}`} className="underline underline-offset-4">
                    {lei(avansuri[i])}
                  </Link>
                </Celula>
              ))}
              <Celula>{lei(avansuriTotal)}</Celula>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-xs text-[var(--text-3)]">
        Avansurile nu intră în total: sunt bani ieșiți din casă pentru care încă nu există
        document. Click pe Casă sau Avansuri pentru registrul lor.
      </p>
    </section>
  )
}
