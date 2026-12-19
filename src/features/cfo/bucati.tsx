// Bucățile pe care le împart paginile cu comutatoare (Vânzări, Meniul zilei):
// comutatorul, cifra mare, caseta mică și locul gol. Scrise o dată, ca o
// schimbare de formă să nu rămână pe jumătate aplicată.

import { useState } from 'react'
import { Markdown } from './Markdown'
import { valoare } from './Casete'
import type { Caseta as CasetaT, Severity, Unitate } from './api'
import { LOCATII } from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

// Caseta „cifrei mari", fie luată dintr-un raport, fie calculată. `light`
// poate lipsi: fără țintă, nu avem de unde ști dacă e bine sau rău.
export interface CifraMare {
  value: number | null
  unit: Unitate
  delta_abs: number | null
  delta_pct: number | null
  delta_label: string | null
  verdict: string
  light: Severity | null
  details_md?: string
  // De unde vine, scris sub cifră. Perioada nu se deduce din ce scrie agentul.
  sursa: string
  // „învechit, ultima actualizare 10.12" când cifra a depășit ritmul ei. Null
  // când e la zi. Vezi `invechire.ts`.
  invechit?: string | null
}

export const BANDA: Record<Severity, string> = {
  green: 'var(--bun)', yellow: 'var(--atentie)', red: 'var(--grav)',
}

export function Comutator<T extends string | number>({
  optiuni, ales, alege, eticheta,
}: {
  optiuni: { cheie: T; nume: string }[]
  ales: T
  alege: (v: T) => void
  eticheta: string
}) {
  return (
    <div className="flex rounded-lg border border-[var(--linie)] bg-[var(--card)] p-0.5" role="group" aria-label={eticheta}>
      {optiuni.map((o) => (
        <button
          key={String(o.cheie)}
          type="button"
          onClick={() => alege(o.cheie)}
          aria-pressed={ales === o.cheie}
          className={`rounded-[6px] px-3 py-1.5 text-sm font-medium transition-colors ${
            ales === o.cheie
              ? 'bg-[var(--accent)] text-white'
              : 'text-[var(--text-2)] hover:bg-black/[0.05]'
          }`}
        >
          {o.nume}
        </button>
      ))}
    </div>
  )
}

export function CifraMarePe({ c }: { c: CifraMare }) {
  const [deschis, setDeschis] = useState(false)
  const areDetalii = !!c.details_md?.trim()
  const banda = c.light ? BANDA[c.light] : 'var(--linie-tare)'

  const diferenta: string[] = []
  if (typeof c.delta_abs === 'number' && Number.isFinite(c.delta_abs)) {
    diferenta.push(`${c.delta_abs >= 0 ? '↑' : '↓'} ${valoare(Math.abs(c.delta_abs), c.unit)}`)
  }
  if (typeof c.delta_pct === 'number' && Number.isFinite(c.delta_pct)) {
    diferenta.push(`${c.delta_pct < 0 ? '−' : '+'}${nr0.format(Math.abs(Math.round(c.delta_pct)))}%`)
  }
  if (c.delta_label) diferenta.push(c.delta_label)

  const continut = (
    <>
      <span className="cifre block text-[44px] font-bold leading-none tracking-tight">
        {c.value == null ? 'fără date încă' : valoare(c.value, c.unit)}
      </span>
      {/* Diferența e scrisă neutru: banda poartă starea. Altfel o lună peste
          țintă dar sub luna trecută arăta „↓ −9%" cu verde, și se citea pe dos. */}
      {diferenta.length > 0 && (
        <span className="cifre mt-2.5 block text-base font-semibold text-[var(--text-2)]">
          {diferenta.join(' · ')}
        </span>
      )}
      <span className="mt-2 block text-sm text-[var(--text)]">{c.verdict}</span>
      {/* Învechirea stă DEASUPRA sursei și e colorată: sursa scrie din ce
          perioadă e cifra, dar nimeni nu face scăderea în cap în fiecare
          dimineață, pentru fiecare casetă. */}
      {c.invechit && (
        <span className="mt-2 block text-xs font-semibold" style={{ color: 'var(--atentie-text)' }}>
          {c.invechit}
        </span>
      )}
      <span className="mt-2 block text-xs text-[var(--text-3)]">
        {c.sursa}
        {areDetalii && (deschis ? ' · ascunde ▴' : ' · detalii ▾')}
      </span>
    </>
  )

  return (
    <div className="relative overflow-hidden rounded-[14px] border border-[var(--linie)] bg-[var(--card)]">
      <span aria-hidden className="absolute bottom-4 left-0 top-4 w-1 rounded-r" style={{ background: banda }} />
      {areDetalii ? (
        <button type="button" onClick={() => setDeschis(!deschis)} aria-expanded={deschis}
          className="block w-full px-5 py-5 pl-6 text-left">
          {continut}
        </button>
      ) : (
        <div className="px-5 py-5 pl-6">{continut}</div>
      )}
      {deschis && areDetalii && (
        <div className="mx-5 mb-5 ml-6 border-t border-[var(--linie)] pt-3">
          <Markdown text={c.details_md!} />
        </div>
      )}
    </div>
  )
}

export function CasetaMica(
  { c, peGrup, invechit }: { c: CasetaT; peGrup: boolean; invechit?: string | null },
) {
  const [deschis, setDeschis] = useState(false)
  const areDetalii = !!c.details_md?.trim()
  const continut = (
    <>
      <span className="block text-[13px] text-[var(--text-2)]">
        {c.title}
        {/* Trei casete „Cumpărări pe furnizor" una lângă alta nu spun care e
            care. Locația se adaugă doar dacă titlul n-o numește deja. */}
        {c.location_id != null && LOCATII[c.location_id]
          && !c.title.toLowerCase().includes(LOCATII[c.location_id].toLowerCase())
          ? ` · ${LOCATII[c.location_id]}` : ''}
      </span>
      <span className="cifre mt-1.5 block text-[26px] font-bold leading-none tracking-tight">
        {valoare(c.value, c.unit)}
      </span>
      <span className="mt-2 block text-sm text-[var(--text)]">{c.verdict}</span>
      {invechit && (
        <span className="mt-1.5 block text-xs font-semibold" style={{ color: 'var(--atentie-text)' }}>
          {invechit}
        </span>
      )}
      {peGrup && (
        <span className="mt-1.5 block text-xs" style={{ color: 'var(--atentie-text)' }}>
          cifra e pe grup — agentul n-a scris-o pe locație
        </span>
      )}
      {areDetalii && (
        <span className="mt-1.5 block text-xs text-[var(--text-3)]">
          {deschis ? 'ascunde ▴' : 'detalii ▾'}
        </span>
      )}
    </>
  )
  return (
    <li className="relative flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-[var(--linie)] bg-[var(--card)]">
      <span aria-hidden className="absolute bottom-3.5 left-0 top-3.5 w-1 rounded-r" style={{ background: BANDA[c.light] }} />
      {areDetalii ? (
        <button type="button" onClick={() => setDeschis(!deschis)} aria-expanded={deschis}
          className="block w-full flex-1 px-4 py-4 pl-5 text-left">{continut}</button>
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

export function Lipsa({ text }: { text: string }) {
  return (
    <li className="flex items-center rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-4">
      <p className="text-sm text-[var(--text-2)]">{text}</p>
    </li>
  )
}
