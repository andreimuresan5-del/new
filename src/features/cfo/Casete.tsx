// Raportul de dimineață: casete, nu text.
//
// Forma vine din machetă. Fiecare casetă răspunde la o singură întrebare —
// „cât e și ce s-a schimbat" — iar explicația stă ascunsă sub ea până la clic.
// Dacă detaliile ar fi afișate din start, grila ar redeveni raportul pe care
// nimeni nu-l citește dimineața.
//
// Culorile sunt de STARE (verde/galben/roșu), nu serii de date: aici chiar
// despre stare e vorba. Nu stau singure — banda din stânga e dublată de linia
// de diferență scrisă în cifre și de verdictul în cuvinte.

import { useState } from 'react'
import { Markdown } from './Markdown'
import type { Caseta as CasetaT, Intrebare, Severity } from './api'
import { LOCATII, useRaspunsuri, useRaspundeLaIntrebare } from './api'
import { mesajEroare, textRaspuns } from './raspunsuri'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Lei pe scurt: 16,9k · 6,4k · 405k. Sub o mie se scrie suma întreagă —
// „0,2k lei" pentru un bon mediu de 180 de lei nu se citește.
export function scurtRon(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  // „58,0k" se citește ca o precizie pe care n-o avem; zecimala zero cade.
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

export function valoare(v: number, unit: CasetaT['unit']): string {
  switch (unit) {
    case 'RON': return `${scurtRon(v)} lei`
    case 'pct': return `${nr1.format(v).replace(',0', '')}%`
    case 'days': return `${nr0.format(v)} ${Math.abs(v) === 1 ? 'zi' : 'zile'}`
    default: return nr0.format(Math.round(v))
  }
}

// Banda din stânga poartă culoarea de stare ca atare; linia de diferență, care
// e text, o poartă pe cea închisă — altfel chihlimbarul nu se citește pe alb.
const BANDA: Record<Severity, string> = {
  green: 'var(--bun)',
  yellow: 'var(--atentie)',
  red: 'var(--grav)',
}
const SCRIS: Record<Severity, string> = {
  green: 'var(--bun-text)',
  yellow: 'var(--atentie-text)',
  red: 'var(--grav-text)',
}

function liniaDiferentei(c: CasetaT): string | null {
  const bucati: string[] = []
  if (typeof c.delta_abs === 'number' && Number.isFinite(c.delta_abs)) {
    const semn = c.delta_abs >= 0 ? '↑' : '↓'
    bucati.push(`${semn} ${c.unit === 'RON' ? scurtRon(Math.abs(c.delta_abs)) : valoare(Math.abs(c.delta_abs), c.unit)}`)
  }
  if (typeof c.delta_pct === 'number' && Number.isFinite(c.delta_pct)) {
    // Minus adevărat (−), nu cratimă: la cifre, cratima se citește greșit.
    const s = `${c.delta_pct < 0 ? '−' : '+'}${nr0.format(Math.abs(Math.round(c.delta_pct)))}%`
    bucati.push(bucati.length ? `· ${s}` : s)
  }
  if (c.delta_label) bucati.push(c.delta_label)
  return bucati.length ? bucati.join(' ') : null
}

function Caseta({ c, deschis, comuta }: { c: CasetaT; deschis: boolean; comuta: () => void }) {
  const areDetalii = !!c.details_md?.trim()
  const diferenta = liniaDiferentei(c)
  const banda = BANDA[c.light]
  const scris = SCRIS[c.light]

  const continut = (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] text-[var(--text-2)]">
          {c.title}
          {/* „Delivery Astur · Astur" nu spune nimic în plus: dacă titlul
              numește deja locația, nu o mai repetăm. */}
          {c.location_id != null && LOCATII[c.location_id]
            && !c.title.toLowerCase().includes(LOCATII[c.location_id].toLowerCase())
            ? ` · ${LOCATII[c.location_id]}` : ''}
        </span>
        {areDetalii && (
          <span className="shrink-0 text-xs text-[var(--text-3)]">
            {deschis ? 'ascunde ▴' : 'detalii ▾'}
          </span>
        )}
      </span>
      <span className="cifre mt-1.5 block text-[32px] font-bold leading-none tracking-tight">
        {valoare(c.value, c.unit)}
      </span>
      {diferenta && (
        <span className="cifre mt-2 block text-sm font-semibold" style={{ color: scris }}>
          {diferenta}
        </span>
      )}
      <span className="mt-2 block text-sm text-[var(--text)]">{c.verdict}</span>
    </>
  )

  return (
    <li
      id={`caseta-${c.id}`}
      className={`relative flex min-w-0 scroll-mt-24 flex-col overflow-hidden rounded-[14px] border bg-[var(--card)] transition-colors ${
        areDetalii ? 'border-[var(--linie)] hover:border-[var(--linie-tare)]' : 'border-[var(--linie)]'
      }`}
    >
      <span
        aria-hidden
        className="absolute bottom-3.5 left-0 top-3.5 w-1 rounded-r"
        style={{ background: banda }}
      />

      {areDetalii ? (
        <button
          type="button"
          onClick={comuta}
          aria-expanded={deschis}
          className="block w-full flex-1 px-4 py-4 pl-5 text-left"
        >
          {continut}
        </button>
      ) : (
        <div className="flex-1 px-4 py-4 pl-5">{continut}</div>
      )}

      {deschis && areDetalii && (
        <div className="mx-4 mb-4 ml-5 border-t border-[var(--linie)] pt-3">
          <Markdown text={c.details_md!} />
        </div>
      )}
    </li>
  )
}

export function Casete({
  casete, max, deschisId, comuta,
}: {
  casete: CasetaT[]; max?: number
  deschisId: string | null; comuta: (id: string) => void
}) {
  const [toate, setToate] = useState(false)
  if (!casete?.length) return null
  const limita = max ?? casete.length
  // O casetă deschisă dintr-o decizie trebuie să se vadă, chiar dacă e a șaptea.
  const peste = deschisId && casete.findIndex((c) => c.id === deschisId) >= limita
  const vizibile = toate || peste ? casete : casete.slice(0, limita)
  const ascunse = casete.length - vizibile.length

  return (
    <div>
      {/* Închise, casetele au aceeași înălțime pe rând. Când una e deschisă,
          trecem pe items-start: altfel o casetă cu tabel ar întinde vecinele
          ei goale pe toată înălțimea lui. */}
      <ul className={`grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${deschisId ? 'items-start' : ''}`}>
        {vizibile.map((c) => (
          <Caseta
            key={c.id} c={c}
            deschis={deschisId === c.id}
            comuta={() => comuta(c.id)}
          />
        ))}
      </ul>
      {ascunse > 0 && (
        <button
          type="button"
          onClick={() => setToate(true)}
          className="mt-3 text-sm font-medium text-[var(--text-2)] underline hover:text-[var(--text)]"
        >
          Încă {ascunse} {ascunse === 1 ? 'casetă' : 'casete'}
        </button>
      )}
    </div>
  )
}

function Rand({
  reportId, i, deschideCaseta,
}: {
  reportId: string; i: Intrebare; deschideCaseta: (id: string) => void
}) {
  const raspunsuri = useRaspunsuri(reportId)
  const raspunde = useRaspundeLaIntrebare()
  const dat = (raspunsuri.data ?? []).find((r) => r.question_id === i.id)

  function buton(valoare: 'approved' | 'rejected', eticheta: string) {
    const ales = dat?.decision === valoare
    return (
      <button
        type="button"
        disabled={raspunde.isPending}
        onClick={() => raspunde.mutate({ reportId, intrebare: i, raspuns: valoare })}
        className={`rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-50 ${
          ales
            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
            : 'border-[var(--linie)] bg-black/[0.03] text-[var(--text)] hover:border-[var(--linie-tare)]'
        }`}
      >
        {eticheta}
      </button>
    )
  }

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5">
      {i.card_id ? (
        <button
          type="button"
          onClick={() => deschideCaseta(i.card_id!)}
          className="min-w-[260px] flex-1 text-left text-sm underline decoration-[var(--linie-tare)] underline-offset-4 hover:decoration-[var(--text-2)]"
          title="Deschide caseta pe care se sprijină întrebarea"
        >
          {i.question}
        </button>
      ) : (
        <span className="min-w-[260px] flex-1 text-sm">{i.question}</span>
      )}
      {typeof i.impact_ron === 'number' && Number.isFinite(i.impact_ron) && (
        <span className="cifre whitespace-nowrap text-sm font-bold">{scurtRon(i.impact_ron)} lei</span>
      )}
      {buton('approved', 'Da')}
      {buton('rejected', 'Nu')}
      {raspunde.isPending && (
        <span className="w-full text-xs text-[var(--text-3)]">se salvează…</span>
      )}
      {/* Eroarea are loc pe ecran. Până pe 19 dec 2026 nu avea, iar un upsert
          refuzat de Postgres arăta exact ca un buton neapăsat. */}
      {raspunde.isError && (
        <span className="w-full text-xs font-semibold" style={{ color: 'var(--grav-text)' }}>
          {mesajEroare(raspunde.error)}
        </span>
      )}
      {dat && !raspunde.isPending && !raspunde.isError && (
        <span className="w-full text-xs text-[var(--text-3)]">{textRaspuns(dat)}</span>
      )}
    </li>
  )
}

export function DeDecis({
  reportId, intrebari, deschideCaseta,
}: {
  reportId: string; intrebari: Intrebare[]; deschideCaseta: (id: string) => void
}) {
  if (!intrebari?.length) return null
  return (
    <section className="mt-7">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
        De decis
      </h2>
      <ul className="mt-2.5 space-y-2">
        {intrebari.map((i) => (
          <Rand key={i.id} reportId={reportId} i={i} deschideCaseta={deschideCaseta} />
        ))}
      </ul>
    </section>
  )
}

// Casetele și întrebările împart o singură stare: care casetă e deschisă. De
// aceea stau împreună — o întrebare trimite la cifra pe care se sprijină, iar
// caseta ei se deschide și se aduce în ecran.
export function RaportCasete({
  reportId, casete, intrebari, max,
}: {
  reportId: string
  casete: CasetaT[]
  intrebari: Intrebare[]
  max?: number
}) {
  const [deschisId, setDeschisId] = useState<string | null>(null)

  function deschideCaseta(id: string) {
    setDeschisId(id)
    // După ce React a desenat caseta deschisă, o aducem în ecran.
    requestAnimationFrame(() => {
      document.getElementById(`caseta-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  return (
    <>
      <Casete
        casete={casete} max={max} deschisId={deschisId}
        comuta={(id) => setDeschisId((v) => (v === id ? null : id))}
      />
      <DeDecis reportId={reportId} intrebari={intrebari} deschideCaseta={deschideCaseta} />
    </>
  )
}
