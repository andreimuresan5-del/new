// Restanțele pe vechime, ca o singură bară împărțită.
//
// O bară, nu trei: 0–30, 30–60 și 60+ sunt bucăți din aceeași datorie, iar
// trei bare alăturate s-ar citi ca trei datorii care se adună. Între bucăți
// rămâne un fir de fundal, ca să se vadă unde se termină una.

import type { Vechime } from './api'

const nr0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })
const nr1 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function lei(v: number): string {
  const a = Math.abs(v)
  if (a >= 100_000) return `${nr0.format(Math.round(v / 1000))}k`
  if (a >= 1000) return `${nr1.format(v / 1000).replace(',0', '')}k`
  return nr0.format(Math.round(v))
}

export function VechimeBara({ v }: { v: Vechime | null }) {
  if (!v) {
    return (
      <div className="rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5">
        <p className="text-sm text-[var(--text-2)]">
          Restanțe pe vechime: fără date încă. Vin din <code>overdue_payables</code>,{' '}
          <code>overdue_30plus</code> și <code>overdue_60plus</code>.
        </p>
      </div>
    )
  }

  const total = v.benzi.reduce((s, b) => s + b.lei, 0) || 1

  return (
    <div className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[13px] text-[var(--text-2)]">Restanțe pe vechime</p>
        <p className="text-xs text-[var(--text-3)]">la {v.zi.split('-').reverse().join('.')}</p>
      </div>

      <div className="mt-3 flex h-7 gap-[2px] overflow-hidden rounded-[6px]">
        {v.benzi.map((b) => (
          <span
            key={b.nume}
            className="min-w-[3px]"
            style={{ width: `${(b.lei / total) * 100}%`, background: b.culoare }}
            title={`${b.nume}: ${lei(b.lei)} lei`}
          />
        ))}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {v.benzi.map((b) => (
          <li key={b.nume} className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: b.culoare }} />
            <span className="text-sm text-[var(--text-2)]">{b.nume}</span>
            <span className="cifre text-sm font-semibold">{lei(b.lei)} lei</span>
            <span className="text-xs text-[var(--text-3)]">
              {nr0.format(Math.round((b.lei / total) * 100))}%
            </span>
          </li>
        ))}
      </ul>

      {v.fara60 && (
        <p className="mt-2.5 text-xs text-[var(--text-3)]">
          Despărțirea 30–60 de peste 60 de zile apare când agentul trimite{' '}
          <code>overdue_60plus</code>. Până atunci n-o deducem — ar fi o cifră inventată.
        </p>
      )}
      {v.neverosimil && (
        <p className="mt-2.5 text-xs" style={{ color: 'var(--grav-text)' }}>
          Cifrele nu se potrivesc între ele: o parte ar ieși negativă. Benzile sunt tăiate la
          zero, deci suma lor nu e restanța totală.
        </p>
      )}
    </div>
  )
}
