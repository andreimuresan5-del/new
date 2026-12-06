// Acasă: șase casete fixe și ce trebuie făcut azi.
//
// Fixe înseamnă aceleași șase, în aceeași ordine, în fiecare zi. Se calculează
// din `cfo_metrics` și `cfo_targets`, NU din raportul agentului: un tablou care
// citește ultimul raport arată ce a ales agentul să scrie în ziua aia.
//
// Când o cifră lipsește, caseta spune DE CE lipsește. „—" ar face aplicația să
// pară stricată exact atunci când de fapt nu i s-au dat datele.

import { Link } from 'react-router-dom'
import { LOCATII, useAlerts, useRecommendations, useLatestDaily } from '../cfo/api'
import {
  azi, cuAni, cuZile, inceputDeLuna, locatiiCuDate, suma, tintaCurenta, ultima,
  useMetrici, useTinte, valoareaZilei, zileCuDate,
  type Metrica, type Tinta,
} from '../metrici/api'
import { METRICI_FOLOSITE } from '../taburi/config'
import { useFonduriProprii } from '../banci/api'
import { CaseteFixe, DeFacutAzi, type CasetaFixa, type DeFacut } from './AcasaCasete'
import { scurtRon } from '../cfo/Casete'

const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string { return `${scurtRon(v)} lei` }
function pct(v: number): string { return `${nr1.format(v).replace(',0', '')}%` }

function ziuaSaptamanii(zi: string): string {
  return new Date(`${zi}T12:00:00Z`).toLocaleDateString('ro-RO', { weekday: 'long' })
}

// ---------- cele șase ----------

function vanzariIeri(m: Metrica[]): CasetaFixa {
  const ieri = cuZile(azi(), -1)
  const v = valoareaZilei(m, 'revenue_net', ieri, 'grup')
  if (v == null) {
    return {
      cheie: 'vanzari-ieri', eticheta: 'Vânzări ieri · grup', valoare: null,
      lipsa: 'Agentul n-a trimis încă vânzările de ieri.', to: '/vanzari',
    }
  }
  const randuri: CasetaFixa['randuri'] = []
  const saptTrecuta = valoareaZilei(m, 'revenue_net', cuZile(ieri, -7), 'grup')
  let banda: CasetaFixa['banda']
  if (saptTrecuta != null && saptTrecuta > 0) {
    const dif = v - saptTrecuta
    const p = (dif / saptTrecuta) * 100
    banda = p <= -10 ? 'red' : p < 0 ? 'yellow' : 'green'
    randuri.push({
      text: `${dif >= 0 ? '↑' : '↓'} ${scurtRon(Math.abs(dif))} · ${p >= 0 ? '+' : '−'}${Math.abs(Math.round(p))}% vs ${ziuaSaptamanii(ieri)}a trecută`,
      stare: banda,
    })
  } else {
    randuri.push({ text: `fără ${ziuaSaptamanii(ieri)}a trecută, nu există comparație` })
  }
  const a = valoareaZilei(m, 'revenue_net', ieri, 1)
  const d = valoareaZilei(m, 'revenue_net', ieri, 2)
  if (a != null || d != null) {
    randuri.push({
      text: [a != null ? `Astur ${scurtRon(a)}` : null, d != null ? `Drunken Rat ${scurtRon(d)}` : null]
        .filter(Boolean).join(' · '),
    })
  }
  return { cheie: 'vanzari-ieri', eticheta: 'Vânzări ieri · grup', valoare: lei(v), randuri, banda, to: '/vanzari' }
}

function lunaCurenta(m: Metrica[], t: Tinta[]): CasetaFixa {
  const ieri = cuZile(azi(), -1)
  const start = inceputDeLuna(ieri)
  const v = suma(m, 'revenue_net', start, ieri, 'grup')
  const tinte = t.filter((x) => x.metric === 'revenue_net' && x.period_start <= ieri && x.period_end >= ieri)
  const tintaTotal = tinte.length ? tinte.reduce((s, x) => s + (x.value ?? 0), 0) : null

  if (v == null) {
    return {
      cheie: 'luna', eticheta: 'Luna curentă · până ieri', valoare: null,
      lipsa: tintaTotal == null
        ? 'Lipsesc și vânzările zilnice, și ținta lunară.'
        : 'Agentul n-a trimis încă vânzările pe zi.',
      to: '/vanzari',
    }
  }

  const randuri: CasetaFixa['randuri'] = []
  let banda: CasetaFixa['banda']
  if (tintaTotal) {
    // Ritmul contează, nu totalul: pe 6 decembrie, 20% din țintă e normal.
    const zileLuna = new Date(Date.UTC(Number(ieri.slice(0, 4)), Number(ieri.slice(5, 7)), 0)).getUTCDate()
    const trecute = Number(ieri.slice(8, 10))
    const asteptat = tintaTotal * (trecute / zileLuna)
    const procentDinTinta = (v / tintaTotal) * 100
    const fataDeRitm = asteptat > 0 ? ((v - asteptat) / asteptat) * 100 : 0
    banda = fataDeRitm <= -15 ? 'red' : fataDeRitm < 0 ? 'yellow' : 'green'
    randuri.push({ text: `${Math.round(procentDinTinta)}% din ținta de ${scurtRon(tintaTotal)}`, stare: banda })
    randuri.push({ text: `în ritmul ăsta ar ieși ${scurtRon((v / trecute) * zileLuna)} până la final` })
  } else {
    randuri.push({ text: 'nu există țintă lunară pusă' })
  }

  // Anul trecut: comparăm doar dacă acoperă aceleași locații. Istoricul
  // importat e numai Astur; pus față în față cu grupul de acum, ar arăta o
  // creștere de 300% care nu s-a întâmplat.
  const startAnTrecut = cuAni(start, -1)
  const ieriAnTrecut = cuAni(ieri, -1)
  const anTrecut = suma(m, 'revenue_net', startAnTrecut, ieriAnTrecut, 'grup')
  const locAcum = locatiiCuDate(m, 'revenue_net', start, ieri)
  const locAtunci = locatiiCuDate(m, 'revenue_net', startAnTrecut, ieriAnTrecut)
  const aceleasiLocatii = locAcum.size === locAtunci.size
    && [...locAcum].every((l) => locAtunci.has(l))

  if (anTrecut != null && anTrecut > 0 && aceleasiLocatii) {
    const p = ((v - anTrecut) / anTrecut) * 100
    randuri.push({ text: `anul trecut, aceleași zile: ${scurtRon(anTrecut)} (${p >= 0 ? '+' : '−'}${Math.abs(Math.round(p))}%)` })
  } else if (anTrecut != null && anTrecut > 0) {
    const numeLoc = [...locAtunci].map((l) => (l == null ? 'grup' : LOCATII[l] ?? `locația ${l}`)).join(' și ')
    randuri.push({ text: `anul trecut avem doar ${numeLoc}: ${scurtRon(anTrecut)} — nu se compară` })
  } else {
    randuri.push({ text: 'anul trecut: fără date' })
  }

  return { cheie: 'luna', eticheta: 'Luna curentă · până ieri', valoare: lei(v), randuri, banda, to: '/vanzari' }
}

function baniDisponibili(
  m: Metrica[], proprii: { valoare: number; dedus: boolean } | null,
): CasetaFixa {
  // Banii din bancă se citesc direct din conturi, nu din ce raportează agentul:
  // la ING, soldul trimis de bancă include linia de credit netrasă, iar agentul
  // îl copiază ca atare. Aici se scade.
  const conturi = proprii ? { valoare: proprii.valoare, zi: '' } : ultima(m, 'cash_balance', 'grup')
  const casa = ultima(m, 'cash_on_hand', 'grup')
  if (!conturi && !casa) {
    return {
      cheie: 'bani', eticheta: 'Bani disponibili', valoare: null,
      lipsa: 'Nici soldul conturilor, nici numerarul din casă n-au ajuns încă.', to: '/banca',
    }
  }
  const total = (conturi?.valoare ?? 0) + (casa?.valoare ?? 0)
  const randuri: CasetaFixa['randuri'] = []
  let banda: CasetaFixa['banda']

  const zile = ultima(m, 'runway_days', 'grup')
  if (zile && !proprii?.dedus) {
    const sapt = zile.valoare / 7
    banda = sapt < 2 ? 'red' : sapt < 4 ? 'yellow' : 'green'
    randuri.push({ text: `acoperă ${nr1.format(sapt).replace(',0', '')} săptămâni de plăți`, stare: banda })
  } else if (zile) {
    // Agentul a calculat acoperirea pe soldul brut al băncii, care includea
    // linia de credit netrasă. Arătată aici, lângă fondurile proprii, ar fi o
    // liniște falsă — mai bine lipsește până o recalculează el.
    banda = 'yellow'
    randuri.push({ text: 'acoperirea e de recalculat: agentul o face pe soldul brut', stare: 'yellow' })
  }

  // Dacă numerarul din casă lipsește, se spune — altfel cifra pare să-l includă.
  randuri.push({
    text: casa
      ? `conturi ${scurtRon(conturi?.valoare ?? 0)} · casă ${scurtRon(casa.valoare)}`
      : 'doar conturile ING; numerarul din casă nu e raportat',
  })
  if (proprii?.dedus) {
    randuri.push({ text: 'fără linia de credit netrasă' })
  }

  return { cheie: 'bani', eticheta: 'Bani disponibili', valoare: lei(total), randuri, banda, to: '/banca' }
}

function furnizoriRestanti(
  m: Metrica[], proprii: { valoare: number; dedus: boolean } | null,
): CasetaFixa {
  const u = ultima(m, 'overdue_payables', 'grup')
  if (!u) {
    return {
      cheie: 'furnizori', eticheta: 'Furnizori restanți', valoare: null,
      lipsa: 'Agentul n-a trimis încă facturile restante.', to: '/furnizori',
    }
  }
  // Comparația se face cu fondurile PROPRII. Cu soldul brut al ING, care
  // include linia netrasă, scria „banii din conturi acoperă suma" pentru 174k
  // pe care firma nu îi are — și cineva ar fi plătit crezând că îi are.
  const bani = proprii ? { valoare: proprii.valoare } : ultima(m, 'cash_balance', 'grup')
  const randuri: CasetaFixa['randuri'] = []
  let banda: CasetaFixa['banda'] = u.valoare > 0 ? 'yellow' : 'green'
  if (bani) {
    const acoperit = u.valoare <= bani.valoare
    banda = u.valoare === 0 ? 'green' : acoperit ? 'yellow' : 'red'
    randuri.push({
      text: acoperit
        ? 'fondurile proprii acoperă suma'
        : `peste fondurile proprii (${scurtRon(bani.valoare)} lei)`,
      stare: banda,
    })
  }
  randuri.push({ text: `la ${u.zi.slice(8, 10)}.${u.zi.slice(5, 7)}` })
  return { cheie: 'furnizori', eticheta: 'Furnizori restanți', valoare: lei(u.valoare), randuri, banda, to: '/furnizori' }
}

function foodCost(m: Metrica[]): CasetaFixa {
  const grup = ultima(m, 'food_cost_real', 'grup')
  if (!grup) {
    return {
      cheie: 'food-cost', eticheta: 'Food cost real', valoare: null,
      lipsa: 'Nu există încă nicio măsurătoare săptămânală.', to: '/stocuri',
    }
  }
  const a = ultima(m, 'food_cost_real', 1)
  const d = ultima(m, 'food_cost_real', 2)
  const randuri: CasetaFixa['randuri'] = []
  const banda: CasetaFixa['banda'] = grup.valoare > 35 ? 'red' : grup.valoare > 30 ? 'yellow' : 'green'
  randuri.push({
    text: grup.valoare > 30 ? `peste 30%` : 'sub 30%',
    stare: banda,
  })
  randuri.push({
    text: [a ? `Astur ${pct(a.valoare)}` : null, d ? `Drunken Rat ${pct(d.valoare)}` : null]
      .filter(Boolean).join(' · ') || `măsurat la ${grup.zi.slice(8, 10)}.${grup.zi.slice(5, 7)}`,
  })
  return { cheie: 'food-cost', eticheta: 'Food cost real', valoare: pct(grup.valoare), randuri, banda, to: '/stocuri' }
}

function asturFataDePrag(m: Metrica[], t: Tinta[]): CasetaFixa {
  const ieri = cuZile(azi(), -1)
  const start = inceputDeLuna(ieri)
  const total = suma(m, 'revenue_net', start, ieri, 1)
  const zile = zileCuDate(m, 'revenue_net', start, ieri, 1)
  const prag = tintaCurenta(t, 'revenue_net_daily_breakeven', 1, ieri)

  if (total == null || zile === 0) {
    return {
      cheie: 'astur-prag', eticheta: 'Astur față de prag', valoare: null,
      lipsa: 'Nu există vânzări pe zi la Astur în luna asta.', to: '/vanzari',
    }
  }
  const media = total / zile
  if (!prag?.value) {
    return {
      cheie: 'astur-prag', eticheta: 'Astur față de prag', valoare: `${scurtRon(media)} lei/zi`,
      randuri: [{ text: 'pragul zilnic nu e pus în ținte' }, { text: `media lunii, ${zile} zile` }],
      to: '/tinte',
    }
  }
  const dif = media - prag.value
  const banda: CasetaFixa['banda'] = dif < -prag.value * 0.1 ? 'red' : dif < 0 ? 'yellow' : 'green'
  return {
    cheie: 'astur-prag', eticheta: 'Astur față de prag', valoare: `${scurtRon(media)} lei/zi`,
    randuri: [
      { text: `${dif >= 0 ? '↑' : '↓'} ${scurtRon(Math.abs(dif))} ${dif >= 0 ? 'peste' : 'sub'} pragul de ${scurtRon(prag.value)}`, stare: banda },
      { text: `media lunii, ${zile} ${zile === 1 ? 'zi' : 'zile'}` },
    ],
    banda, to: '/vanzari',
  }
}

// ---------- pagina ----------

export function AcasaPage() {
  const metrici = useMetrici(METRICI_FOLOSITE)
  const tinte = useTinte()
  const proprii = useFonduriProprii()
  const alerte = useAlerts(true)
  const recomandari = useRecommendations()
  const raport = useLatestDaily()

  const m = metrici.data ?? []
  const t = tinte.data ?? []

  const casete: CasetaFixa[] = metrici.isLoading || tinte.isLoading
    ? []
    : [
        vanzariIeri(m), lunaCurenta(m, t), baniDisponibili(m, proprii.seIncarca ? null : proprii),
        furnizoriRestanti(m, proprii.seIncarca ? null : proprii), foodCost(m), asturFataDePrag(m, t),
      ]

  const rosii = (alerte.data ?? []).filter((a) => a.severity === 'red')
  const deDecis = (recomandari.data ?? []).filter((r) => r.status === 'proposed')
  const intrebari = (raport.data?.decisions ?? [])

  const toate: DeFacut[] = [
    ...rosii.map((a) => ({ cheie: `a-${a.id}`, nivel: 'red' as const, titlu: a.title, detaliu: a.message })),
    ...deDecis.map((r) => ({
      cheie: `r-${r.id}`, nivel: 'yellow' as const, titlu: r.decision_needed || r.title,
      detaliu: r.impact_ron_month ? `așteaptă răspunsul vostru · ${scurtRon(r.impact_ron_month)} lei/lună` : 'așteaptă răspunsul vostru',
    })),
    ...intrebari.map((i) => ({
      cheie: `i-${i.id}`, nivel: 'yellow' as const, titlu: i.question,
      detaliu: i.impact_ron ? `așteaptă răspunsul vostru · ${scurtRon(i.impact_ron)} lei` : 'așteaptă răspunsul vostru',
    })),
  ]

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 lg:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">Acasă</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">
        {new Date().toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' })}
      </p>

      {metrici.isLoading || tinte.isLoading ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-32 rounded-[14px] border border-[var(--linie)] bg-[var(--card)]" />
          ))}
        </div>
      ) : (
        <div className="mt-5"><CaseteFixe casete={casete} /></div>
      )}

      <DeFacutAzi
        randuri={toate.slice(0, 5)}
        total={toate.length}
        link={<Link to="/decizii" className="underline">Decizii</Link>}
      />
    </div>
  )
}
