import { useState } from 'react'
import { LOCATII, useDecideRecommendation, useRecommendations, type Recommendation } from './api'
import { Gol, bani, ziua } from './ui'

const CATEGORII: Record<Recommendation['category'], { nume: string; clasa: string }> = {
  stop_loss: { nume: 'Oprește o pierdere', clasa: 'bg-[var(--grav-fundal)] text-[var(--grav-text)]' },
  protect_cash: { nume: 'Apără banii', clasa: 'bg-[var(--atentie-fundal)] text-[var(--atentie-text)]' },
  growth: { nume: 'Aduce venit', clasa: 'bg-[var(--bun-fundal)] text-[var(--bun-text)]' },
}

const STARI: Record<string, string> = {
  approved: 'Aprobată',
  rejected: 'Respinsă',
  in_progress: 'În lucru',
  done: 'Făcută',
  expired: 'Expirată',
}

function Card({ r }: { r: Recommendation }) {
  const [nota, setNota] = useState('')
  const [deschis, setDeschis] = useState<null | 'approved' | 'rejected'>(null)
  const decide = useDecideRecommendation()
  const cat = CATEGORII[r.category]
  const nedecisa = r.status === 'proposed'

  return (
    <li className="rounded-xl border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cat.clasa}`}>{cat.nume}</span>
        {r.location_id && (
          <span className="text-xs text-[var(--text-3)]">{LOCATII[r.location_id] ?? `locația ${r.location_id}`}</span>
        )}
        {!nedecisa && (
          <span className="text-xs font-medium text-[var(--text-2)]">
            {STARI[r.status] ?? r.status}
            {r.decided_by ? ` de ${r.decided_by}` : ''}
          </span>
        )}
      </div>

      <p className="mt-2 text-sm font-semibold text-[var(--text)]">{r.title}</p>
      <p className="mt-1 text-sm text-[var(--text-2)]">{r.rationale}</p>

      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[var(--text-2)]">
        {r.impact_ron_month != null && (
          <div>
            <dt className="inline">Impact: </dt>
            <dd className="inline font-medium text-[var(--text)]">{bani(r.impact_ron_month)}/lună</dd>
          </div>
        )}
        {r.effort && <div><dt className="inline">Efort: </dt><dd className="inline">{r.effort}</dd></div>}
        {r.risk && <div><dt className="inline">Risc: </dt><dd className="inline">{r.risk}</dd></div>}
        {r.owner && <div><dt className="inline">Cine: </dt><dd className="inline">{r.owner}</dd></div>}
        {r.due_date && <div><dt className="inline">Până la: </dt><dd className="inline">{ziua(r.due_date)}</dd></div>}
      </dl>

      {r.impact_note && <p className="mt-2 text-xs text-[var(--text-3)]">{r.impact_note}</p>}

      <p className="mt-3 rounded-md bg-black/[0.03] p-3 text-sm font-medium text-[var(--text)]">
        {r.decision_needed}
      </p>

      {r.decision_note && (
        <p className="mt-2 text-xs text-[var(--text-2)]">Notă la decizie: {r.decision_note}</p>
      )}

      {r.outcome && (
        <p className="mt-2 rounded-md bg-green-50 p-3 text-sm text-green-900">
          Rezultat: {r.outcome}
          {r.outcome_ron != null ? ` (${bani(r.outcome_ron)})` : ''}
        </p>
      )}

      {nedecisa && !deschis && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDeschis('approved')}
            className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-black/80"
          >
            Aprob
          </button>
          <button
            type="button"
            onClick={() => setDeschis('rejected')}
            className="rounded-md border border-[var(--linie)] px-3 py-1.5 text-xs font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)]"
          >
            Resping
          </button>
        </div>
      )}

      {deschis && (
        <div className="mt-3">
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            rows={2}
            placeholder={deschis === 'rejected' ? 'De ce nu (ajută agentul să nu re-propună)' : 'Notă (opțional)'}
            className="w-full rounded-md border border-[var(--linie)] p-2 text-sm"
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={decide.isPending}
              onClick={() =>
                decide.mutate({ id: r.id, status: deschis, note: nota.trim() || undefined }, {
                  onSuccess: () => { setDeschis(null); setNota('') },
                })
              }
              className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-black/80 disabled:opacity-50"
            >
              {deschis === 'approved' ? 'Aprob' : 'Resping'}
            </button>
            <button
              type="button"
              onClick={() => setDeschis(null)}
              className="text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)]"
            >
              Renunță
            </button>
          </div>
          {deschis === 'approved' && (
            <p className="mt-2 text-xs text-[var(--text-3)]">
              Agentul verifică rezultatul peste 30 de zile și îl scrie aici.
            </p>
          )}
        </div>
      )}
    </li>
  )
}

export function RecomandariPage() {
  const { data, isLoading } = useRecommendations()
  const nedecise = (data ?? []).filter((r) => r.status === 'proposed')
  const restul = (data ?? []).filter((r) => r.status !== 'proposed')

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-16 sm:px-6">
      <h1 className="text-xl font-semibold text-[var(--text)]">Recomandări</h1>
      <p className="mt-1 text-sm text-[var(--text-2)]">
        Fiecare vine cu o întrebare concretă. Decizia o luați tu sau Alex, și rămâne scrisă.
      </p>

      {isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}
      {!isLoading && (data ?? []).length === 0 && <Gol text="Nicio recomandare încă." />}

      {nedecise.length > 0 && (
        <>
          <h2 className="mt-6 text-sm font-semibold text-[var(--text)]">Așteaptă decizie</h2>
          <ul className="mt-3 space-y-3">{nedecise.map((r) => <Card key={r.id} r={r} />)}</ul>
        </>
      )}

      {restul.length > 0 && (
        <>
          <h2 className="mt-8 text-sm font-semibold text-[var(--text)]">Decise</h2>
          <ul className="mt-3 space-y-3">{restul.map((r) => <Card key={r.id} r={r} />)}</ul>
        </>
      )}
    </div>
  )
}
