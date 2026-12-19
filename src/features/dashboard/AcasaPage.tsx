// Acasă: șase indicatori de conducere, citiți din `cfo_metrics`.
//
// Se citește ULTIMA valoare a fiecărui indicator, oricât de veche. Sunt cifre
// săptămânale (agentul le pune pe duminică); dacă am cere „ieri", pagina ar fi
// goală șase zile din șapte.
//
// Când un indicator lipsește, caseta scrie „fără date încă". NU zero: zero e o
// cifră, și ar însemna altceva — un EBITDA de 0 nu e același lucru cu un EBITDA
// pe care nu-l știm.

import { Link } from 'react-router-dom'
import { LOCATII, useAlerts, useRecommendations, useLatestDaily } from '../cfo/api'
import { scurtRon } from '../cfo/Casete'
import { ultima, useMetrici, useTinte, type Metrica, type Tinta } from '../metrici/api'
import { CADENTA_METRIC, METRICI_ACASA } from '../cfo/catalog'
import { invechireaZilei, ziDeAzi } from '../cfo/invechire'
import { useFonduriProprii } from '../banci/api'
import { CaseteFixe, DeFacutAzi, type CasetaFixa, type DeFacut } from './AcasaCasete'
import { BreakEven } from './BreakEven'

const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

const FARA = 'fără date încă'

function pct(v: number): string { return `${nr1.format(v).replace(',0', '')}%` }
function lei(v: number): string { return `${scurtRon(v)} lei` }
function semn(v: number): string { return v >= 0 ? '+' : '−' }
function zs(zi: string): string { return `${zi.slice(8, 10)}.${zi.slice(5, 7)}` }

// Costul real al personalului e o țintă, nu o măsurătoare: fără el, EBITDA și
// prime cost se calculează pe o estimare, iar caseta trebuie s-o spună.
function faraCostPersonal(tinte: Tinta[], locatii: number[]): number[] {
  return locatii.filter((l) => !tinte.some(
    (t) => t.metric === 'labour_cost_total' && t.location_id === l,
  ))
}

function numeLocatii(ids: number[]): string {
  return ids.map((l) => LOCATII[l] ?? `locația ${l}`).join(' și ')
}

// Cât de veche e cifra care dă caseta. Ritmul vine din catalog, nu de aici:
// un indicator săptămânal are alt prag decât unul zilnic, iar pragul nu se
// scrie de două ori.
function inv(zi: string | undefined, metric: string): string | null {
  if (!zi) return null
  return invechireaZilei(zi, CADENTA_METRIC[metric] ?? 'saptamanal', ziDeAzi()).eticheta
}

// ---------- cele șase ----------

function cashRunway(m: Metrica[]): CasetaFixa {
  // Agentul poate trimite ori săptămâni, ori zile. Le acceptăm pe amândouă:
  // altfel caseta ar fi goală din cauza unei unități, nu a lipsei cifrei.
  const sapt = ultima(m, 'cash_runway_weeks', 'grup')
  const zile = ultima(m, 'cash_runway_days', 'grup')
  const valoare = sapt?.valoare ?? (zile ? zile.valoare / 7 : null)

  if (valoare == null) {
    return {
      cheie: 'runway', eticheta: 'Cash runway', valoare: null,
      lipsa: FARA, to: '/indicator/cash_runway_weeks',
    }
  }
  const banda: CasetaFixa['banda'] = valoare < 2 ? 'red' : valoare < 4 ? 'yellow' : 'green'
  const zi = (sapt ?? zile)!.zi
  return {
    cheie: 'runway', eticheta: 'Cash runway',
    valoare: `${nr1.format(valoare).replace(',0', '')} săpt.`,
    randuri: [
      {
        text: valoare < 2 ? 'sub două săptămâni'
          : valoare < 4 ? 'sub patru săptămâni' : 'peste patru săptămâni',
        stare: banda,
      },
      { text: sapt ? `la ${zs(zi)}` : `din ${nr0.format(zile!.valoare)} zile, la ${zs(zi)}` },
    ],
    banda, to: '/indicator/cash_runway_weeks',
    invechit: inv(zi, sapt ? 'cash_runway_weeks' : 'cash_runway_days'),
  }
}

function ebitda(m: Metrica[], tinte: Tinta[]): CasetaFixa {
  const grup = ultima(m, 'ebitda_mtd', 'grup')
  if (!grup) {
    return {
      cheie: 'ebitda', eticheta: 'EBITDA lunar', valoare: null,
      lipsa: FARA, to: '/indicator/ebitda_mtd',
    }
  }
  const grupPct = ultima(m, 'ebitda_mtd_pct', 'grup')
  const banda: CasetaFixa['banda'] = grup.valoare < 0 ? 'red' : 'green'
  const randuri: CasetaFixa['randuri'] = [{
    text: grupPct ? `${pct(grupPct.valoare)} din vânzări` : (grup.valoare < 0 ? 'negativ' : 'pozitiv'),
    stare: banda,
  }]

  const peLocatii = [1, 2]
    .map((l) => ({ l, v: ultima(m, 'ebitda_mtd', l), p: ultima(m, 'ebitda_mtd_pct', l) }))
    .filter((x) => x.v)
  if (peLocatii.length) {
    randuri.push({
      text: peLocatii.map((x) =>
        `${LOCATII[x.l]} ${semn(x.v!.valoare)}${scurtRon(Math.abs(x.v!.valoare))}${x.p ? ` (${pct(x.p.valoare)})` : ''}`,
      ).join(' · '),
    })
  }
  const fara = faraCostPersonal(tinte, [1, 2])
  if (fara.length) randuri.push({ text: `fără costul real al personalului la ${numeLocatii(fara)}` })

  return {
    cheie: 'ebitda', eticheta: 'EBITDA lunar',
    valoare: `${semn(grup.valoare)}${scurtRon(Math.abs(grup.valoare))} lei`,
    randuri, banda, to: '/indicator/ebitda_mtd',
    invechit: inv(grup.zi, 'ebitda_mtd'),
  }
}

function primeCost(m: Metrica[], tinte: Tinta[]): CasetaFixa {
  const grup = ultima(m, 'prime_cost_pct', 'grup')
  if (!grup) {
    return {
      cheie: 'prime', eticheta: 'Prime cost', valoare: null,
      lipsa: FARA, to: '/indicator/prime_cost_pct',
    }
  }
  const banda: CasetaFixa['banda'] = grup.valoare > 70 ? 'red' : grup.valoare > 65 ? 'yellow' : 'green'
  const randuri: CasetaFixa['randuri'] = [{
    text: grup.valoare > 70 ? 'peste 70%' : grup.valoare > 65 ? 'între 65 și 70%' : 'sub 65%',
    stare: banda,
  }]

  const peLocatii = [1, 2].map((l) => ({ l, v: ultima(m, 'prime_cost_pct', l) })).filter((x) => x.v)
  if (peLocatii.length) {
    randuri.push({ text: peLocatii.map((x) => `${LOCATII[x.l]} ${pct(x.v!.valoare)}`).join(' · ') })
  }

  // `prime_cost_basis = 0` înseamnă că nu s-a folosit consumul real, ci rețeta.
  const baza = ultima(m, 'prime_cost_basis', 'grup')
  if (baza && baza.valoare === 0) randuri.push({ text: 'pe food cost teoretic' })

  const fara = faraCostPersonal(tinte, [1, 2])
  if (fara.length) randuri.push({ text: `fără costul real al personalului la ${numeLocatii(fara)}` })

  return {
    cheie: 'prime', eticheta: 'Prime cost', valoare: pct(grup.valoare),
    randuri, banda, to: '/indicator/prime_cost_pct',
    invechit: inv(grup.zi, 'prime_cost_pct'),
  }
}

function crestere(m: Metrica[]): CasetaFixa {
  const grup = ultima(m, 'revenue_yoy_pct', 'grup')
  const oaspeti = ultima(m, 'guests_yoy_pct', 'grup')

  const randuri: CasetaFixa['randuri'] = []
  let banda: CasetaFixa['banda']
  let valoare: string | null = null

  if (grup) {
    valoare = `${semn(grup.valoare)}${pct(Math.abs(grup.valoare))}`
    banda = grup.valoare < -10 ? 'red' : grup.valoare < 0 ? 'yellow' : 'green'
    randuri.push({ text: 'vânzări față de anul trecut', stare: banda })
    if (oaspeti) {
      randuri.push({ text: `clienți ${semn(oaspeti.valoare)}${pct(Math.abs(oaspeti.valoare))} față de anul trecut` })
    }
  }

  // Unde nu avem an trecut (Drunken Rat), ținem locul cu trendul pe 4 săptămâni
  // — dar sub eticheta lui, nu strecurat ca și cum ar fi aceeași comparație.
  const trend = [1, 2]
    .map((l) => ({ l, y: ultima(m, 'revenue_yoy_pct', l), t: ultima(m, 'revenue_4w_trend_pct', l) }))
    .filter((x) => !x.y && x.t)
  for (const x of trend) {
    randuri.push({ text: `${LOCATII[x.l]}: trend 4 săpt. ${semn(x.t!.valoare)}${pct(Math.abs(x.t!.valoare))}` })
  }

  if (!valoare && trend.length === 0) {
    return {
      cheie: 'crestere', eticheta: 'Creștere', valoare: null,
      lipsa: FARA, to: '/indicator/revenue_yoy_pct',
    }
  }
  if (!valoare) {
    const x = trend[0]
    valoare = `${semn(x.t!.valoare)}${pct(Math.abs(x.t!.valoare))}`
    banda = x.t!.valoare < 0 ? 'yellow' : 'green'
    randuri.unshift({ text: 'trend 4 săpt., fără an trecut', stare: banda })
  }

  return {
    cheie: 'crestere', eticheta: 'Creștere', valoare, randuri, banda,
    to: '/indicator/revenue_yoy_pct',
    invechit: grup
      ? inv(grup.zi, 'revenue_yoy_pct')
      : inv(trend[0]?.t?.zi, 'revenue_4w_trend_pct'),
  }
}

function presiuneaDatoriilor(m: Metrica[], proprii: { valoare: number } | null): CasetaFixa {
  const restante = ultima(m, 'overdue_30plus', 'grup')
  const scadente = ultima(m, 'debt_due_30d', 'grup')
  if (!restante && !scadente) {
    return {
      cheie: 'datorii', eticheta: 'Presiunea datoriilor', valoare: null,
      lipsa: FARA, to: '/indicator/overdue_30plus',
    }
  }

  const total = (restante?.valoare ?? 0) + (scadente?.valoare ?? 0)
  const bani = proprii ? proprii.valoare : (ultima(m, 'cash_balance', 'grup')?.valoare ?? null)

  const randuri: CasetaFixa['randuri'] = []
  let banda: CasetaFixa['banda']
  if (bani != null) {
    banda = total > bani ? 'red' : total > bani * 0.7 ? 'yellow' : 'green'
    randuri.push({
      text: total > bani
        ? `peste banii din conturi (${scurtRon(bani)} lei)`
        : `acoperite de banii din conturi (${scurtRon(bani)} lei)`,
      stare: banda,
    })
  }
  randuri.push({
    text: [
      restante ? `restante peste 30 de zile ${scurtRon(restante.valoare)}` : null,
      scadente ? `scadente în 30 de zile ${scurtRon(scadente.valoare)}` : null,
    ].filter(Boolean).join(' · '),
  })

  return {
    cheie: 'datorii', eticheta: 'Presiunea datoriilor', valoare: lei(total),
    randuri, banda, to: '/indicator/overdue_30plus',
    // Cea mai veche dintre cele două: caseta le adună, deci e la zi doar dacă
    // amândouă sunt.
    invechit: inv(restante?.zi, 'overdue_30plus') ?? inv(scadente?.zi, 'debt_due_30d'),
  }
}

function peOraLucrata(m: Metrica[]): CasetaFixa {
  const peLocatii = [1, 2].map((l) => ({ l, v: ultima(m, 'revenue_per_labour_hour', l) })).filter((x) => x.v)
  const grup = ultima(m, 'revenue_per_labour_hour', 'grup')
  if (peLocatii.length === 0 && !grup) {
    return {
      cheie: 'ora', eticheta: 'Vânzări pe oră lucrată', valoare: null, lipsa: FARA,
      to: '/indicator/revenue_per_labour_hour',
    }
  }
  const valoare = grup?.valoare ?? (peLocatii.reduce((s, x) => s + x.v!.valoare, 0) / peLocatii.length)
  return {
    cheie: 'ora', eticheta: 'Vânzări pe oră lucrată',
    valoare: `${nr0.format(Math.round(valoare))} lei/oră`,
    randuri: [
      { text: peLocatii.map((x) => `${LOCATII[x.l]} ${nr0.format(Math.round(x.v!.valoare))}`).join(' · ') || 'pe grup' },
      ...(grup ? [] : [{ text: 'media locațiilor' }]),
    ],
    to: '/indicator/revenue_per_labour_hour',
    invechit: inv((grup ?? peLocatii[0]?.v)?.zi, 'revenue_per_labour_hour'),
  }
}

// ---------- pagina ----------

export function AcasaPage() {
  const metrici = useMetrici(METRICI_ACASA)
  const tinte = useTinte()
  const proprii = useFonduriProprii()
  const alerte = useAlerts(true)
  const recomandari = useRecommendations()
  const raport = useLatestDaily()

  const m = metrici.data ?? []
  const t = tinte.data ?? []
  const seIncarca = metrici.isLoading || tinte.isLoading

  const casete: CasetaFixa[] = seIncarca ? [] : [
    cashRunway(m),
    ebitda(m, t),
    primeCost(m, t),
    crestere(m),
    presiuneaDatoriilor(m, proprii.seIncarca ? null : proprii),
    peOraLucrata(m),
  ]

  const rosii = (alerte.data ?? []).filter((a) => a.severity === 'red')
  const deDecis = (recomandari.data ?? []).filter((r) => r.status === 'proposed')
  const intrebari = raport.data?.decisions ?? []

  // Toate duc la Decizii: acolo sunt butoanele. Rândurile de aici n-au avut
  // niciodată, iar un click pe o întrebare nu făcea nimic.
  const toate: DeFacut[] = [
    ...rosii.map((a) => ({
      cheie: `a-${a.id}`, nivel: 'red' as const, titlu: a.title, detaliu: a.message,
      to: '/decizii',
    })),
    ...deDecis.map((r) => ({
      cheie: `r-${r.id}`, nivel: 'yellow' as const, titlu: r.decision_needed || r.title,
      to: '/decizii',
      detaliu: r.impact_ron_month
        ? `așteaptă răspunsul vostru · ${scurtRon(r.impact_ron_month)} lei/lună`
        : 'așteaptă răspunsul vostru',
    })),
    ...intrebari.map((i) => ({
      cheie: `i-${i.id}`, nivel: 'yellow' as const, titlu: i.question, to: '/decizii',
      detaliu: i.impact_ron
        ? `așteaptă răspunsul vostru · ${scurtRon(i.impact_ron)} lei`
        : 'așteaptă răspunsul vostru',
    })),
  ]

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">Acasă</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">
        {new Date().toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' })}
      </p>

      {seIncarca ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-32 rounded-[14px] border border-[var(--linie)] bg-[var(--card)]" />
          ))}
        </div>
      ) : (
        <>
          <div className="mt-5"><BreakEven randuri={m} /></div>
          <div className="mt-3"><CaseteFixe casete={casete} /></div>
        </>
      )}

      <DeFacutAzi
        randuri={toate.slice(0, 5)}
        total={toate.length}
        link={<Link to="/decizii" className="underline">Decizii</Link>}
      />
    </div>
  )
}
