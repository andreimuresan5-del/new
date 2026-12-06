// Țintele: perioadă, locație, indicator, valoare, praguri.
//
// Le scriu ei, nu agentul. O țintă pusă de agent ar fi o țintă pe care și-o
// dă singur — iar „sub țintă" n-ar mai însemna nimic.

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabaseClient'
import { LOCATII } from '../cfo/api'
import { Gol } from '../cfo/ui'
import { azi, useTinte, type Tinta } from './api'
import { SolduriInitiale } from '../trezorerie/SolduriInitiale'
import { CrediteForm } from '../banci/CrediteForm'

const nr = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

const INDICATORI: { cheie: string; nume: string; unit: Tinta['unit'] }[] = [
  { cheie: 'revenue_net', nume: 'Vânzări nete (pe perioadă)', unit: 'RON' },
  { cheie: 'revenue_net_daily_breakeven', nume: 'Prag zilnic de rentabilitate', unit: 'RON' },
  { cheie: 'purchases_to_sales', nume: 'Cumpărări / vânzări', unit: 'pct' },
  { cheie: 'food_cost_real', nume: 'Food cost real', unit: 'pct' },
  { cheie: 'labour_cost_pct', nume: 'Cost personal', unit: 'pct' },
  { cheie: 'avg_check', nume: 'Bon mediu', unit: 'RON' },
  { cheie: 'covers', nume: 'Clienți', unit: 'count' },
  // Costurile fixe lunare. Agentul le citește din current_targets și fără ele
  // nu poate calcula nici EBITDA, nici prime cost pe cifre reale.
  { cheie: 'labour_cost_total', nume: 'Cost total personal (lună)', unit: 'RON' },
  { cheie: 'rent_monthly', nume: 'Chirie (lună)', unit: 'RON' },
  // Zilele de stoc: `value` e linia desenată pe bară, `warn_value` și
  // `crit_value` sunt pragurile culorii. La bar nu coincid — linia stă la 15,
  // galbenul începe la 21. Agentul citește aceleași rânduri.
  { cheie: 'stock_days_kitchen', nume: 'Zile de stoc · bucătărie', unit: 'days' },
  { cheie: 'stock_days_bar', nume: 'Zile de stoc · bar', unit: 'days' },
  { cheie: 'stock_days_tobacco', nume: 'Zile de stoc · tutun', unit: 'days' },
]

function numeIndicator(cheie: string): string {
  return INDICATORI.find((i) => i.cheie === cheie)?.nume ?? cheie
}

function scrie(t: Tinta, camp: 'value' | 'warn_value' | 'crit_value'): string {
  const v = t[camp]
  if (v == null) return '—'
  switch (t.unit) {
    case 'pct': return `${v}%`
    case 'days': return `${nr.format(v)} ${Math.abs(v) === 1 ? 'zi' : 'zile'}`
    case 'weeks': return `${nr.format(v)} săpt.`
    case 'count': return nr.format(v)
    default: return `${nr.format(v)} lei`
  }
}

function useSalveazaTinta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (t: Partial<Tinta> & Pick<Tinta, 'period_start' | 'period_end' | 'metric'>) => {
      const { error } = await supabase.from('cfo_targets').upsert({
        period_start: t.period_start,
        period_end: t.period_end,
        location_id: t.location_id ?? null,
        metric: t.metric,
        value: t.value ?? null,
        unit: t.unit ?? null,
        warn_value: t.warn_value ?? null,
        crit_value: t.crit_value ?? null,
        note: t.note ?? null,
      }, { onConflict: 'period_start,location_id,metric' })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cfo_targets'] }),
  })
}

function useStergeTinta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (t: Tinta) => {
      let q = supabase.from('cfo_targets').delete()
        .eq('period_start', t.period_start).eq('metric', t.metric)
      q = t.location_id == null ? q.is('location_id', null) : q.eq('location_id', t.location_id)
      const { error } = await q
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cfo_targets'] }),
  })
}

function lunaCurenta(): { start: string; end: string } {
  const z = azi()
  const start = `${z.slice(0, 7)}-01`
  const ultima = new Date(Date.UTC(Number(z.slice(0, 4)), Number(z.slice(5, 7)), 0))
  return { start, end: ultima.toISOString().slice(0, 10) }
}

export function TintePage() {
  const { data, isLoading } = useTinte()
  const salveaza = useSalveazaTinta()
  const sterge = useStergeTinta()
  const implicit = lunaCurenta()

  const [deschis, setDeschis] = useState(false)
  const [start, setStart] = useState(implicit.start)
  const [end, setEnd] = useState(implicit.end)
  const [locatie, setLocatie] = useState<string>('')
  const [metric, setMetric] = useState(INDICATORI[0].cheie)
  const [valoare, setValoare] = useState('')
  const [galben, setGalben] = useState('')
  const [rosu, setRosu] = useState('')
  const [nota, setNota] = useState('')

  const unit = INDICATORI.find((i) => i.cheie === metric)?.unit ?? 'RON'
  const numar = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))
  const valid = start && end && start <= end
    && (numar(valoare) != null || numar(galben) != null || numar(rosu) != null)

  const azi_ = azi()
  const inVigoare = (data ?? []).filter((t) => t.period_start <= azi_ && t.period_end >= azi_)
  const restul = (data ?? []).filter((t) => !(t.period_start <= azi_ && t.period_end >= azi_))

  function rand(t: Tinta) {
    return (
      <li key={`${t.period_start}-${t.location_id ?? 'grup'}-${t.metric}`}
        className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium">
            {numeIndicator(t.metric)}
            <span className="ml-2 text-[var(--text-2)]">
              · {t.location_id == null ? 'grup' : LOCATII[t.location_id] ?? `locația ${t.location_id}`}
            </span>
          </p>
          <p className="cifre text-sm font-semibold">{scrie(t, 'value')}</p>
        </div>
        <p className="mt-1 text-xs text-[var(--text-3)]">
          {t.period_start.split('-').reverse().join('.')} – {t.period_end.split('-').reverse().join('.')}
          {t.warn_value != null && ` · galben peste ${scrie(t, 'warn_value')}`}
          {t.crit_value != null && ` · roșu peste ${scrie(t, 'crit_value')}`}
        </p>
        {t.note && <p className="mt-1 text-sm text-[var(--text-2)]">{t.note}</p>}
        <button
          type="button"
          disabled={sterge.isPending}
          onClick={() => sterge.mutate(t)}
          className="mt-2 text-xs font-medium text-[var(--text-3)] hover:text-[var(--grav-text)] disabled:opacity-50"
        >
          Șterge
        </button>
      </li>
    )
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">Ținte</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">
        Le puneți voi. Agentul le citește și raportează față de ele; fără ele poate spune
        doar „mai puțin decât săptămâna trecută", nu „sub țintă".
      </p>

      <button
        type="button"
        onClick={() => setDeschis((v) => !v)}
        className="mt-4 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white"
      >
        {deschis ? 'Renunță' : 'Adaugă o țintă'}
      </button>

      {deschis && (
        <div className="mt-4 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">De la</span>
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Până la</span>
              <input type="date" value={end} onChange={(e) => setEnd(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Locația</span>
              <select value={locatie} onChange={(e) => setLocatie(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2">
                <option value="">Grup (amândouă)</option>
                <option value="1">Astur</option>
                <option value="2">Drunken Rat</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Indicator</span>
              <select value={metric} onChange={(e) => setMetric(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2">
                {INDICATORI.map((i) => <option key={i.cheie} value={i.cheie}>{i.nume}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Ținta ({unit === 'pct' ? '%' : 'lei'})</span>
              <input inputMode="decimal" value={valoare} onChange={(e) => setValoare(e.target.value)}
                placeholder="lasă gol dacă are doar praguri"
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="block text-[var(--text-2)]">Prag galben</span>
                <input inputMode="decimal" value={galben} onChange={(e) => setGalben(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
              </label>
              <label className="text-sm">
                <span className="block text-[var(--text-2)]">Prag roșu</span>
                <input inputMode="decimal" value={rosu} onChange={(e) => setRosu(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
              </label>
            </div>
          </div>
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2}
            placeholder="De ce atât? (opțional, dar agentul citește nota)"
            className="mt-3 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2 text-sm" />
          <button
            type="button"
            disabled={!valid || salveaza.isPending}
            onClick={() => salveaza.mutate({
              period_start: start, period_end: end,
              location_id: locatie === '' ? null : Number(locatie),
              metric, unit,
              value: numar(valoare), warn_value: numar(galben), crit_value: numar(rosu),
              note: nota.trim() || null,
            }, { onSuccess: () => { setDeschis(false); setValoare(''); setGalben(''); setRosu(''); setNota('') } })}
            className="mt-3 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Salvează
          </button>
        </div>
      )}

      {isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}
      {!isLoading && (data ?? []).length === 0 && <Gol text="Nicio țintă pusă." />}

      {inVigoare.length > 0 && (
        <section className="mt-6">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">În vigoare azi</h2>
          <ul className="mt-2.5 space-y-2">{inVigoare.map(rand)}</ul>
        </section>
      )}
      {restul.length > 0 && (
        <section className="mt-7">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">Alte perioade</h2>
          <ul className="mt-2.5 space-y-2">{restul.map(rand)}</ul>
        </section>
      )}

      <SolduriInitiale />
      <CrediteForm />
    </div>
  )
}
