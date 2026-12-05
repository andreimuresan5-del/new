import type { Severity } from './api'

const nf = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

export function bani(v: number | null | undefined): string {
  if (v == null) return '—'
  return `${nf.format(v)} lei`
}

export function ziua(d: string): string {
  return new Date(d).toLocaleDateString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function perioada(start: string, end: string): string {
  if (start === end) return ziua(start)
  return `${new Date(start).toLocaleDateString('ro-RO', { day: '2-digit', month: 'short' })} – ${ziua(end)}`
}

const culoare: Record<Severity, string> = {
  red: 'bg-[var(--grav)]',
  yellow: 'bg-[var(--atentie)]',
  green: 'bg-[var(--bun)]',
}

export function Bec({ nivel, className = '' }: { nivel: Severity; className?: string }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${culoare[nivel]} ${className}`} />
}

export function Gol({ text }: { text: string }) {
  return (
    <div className="mt-6 rounded-lg border border-dashed border-[var(--linie-tare)] p-8 text-center">
      <p className="text-sm text-[var(--text-2)]">{text}</p>
    </div>
  )
}
