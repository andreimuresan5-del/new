import { useState } from 'react'
import { LOCATII, useAlerts, useSetAlertStatus, type Alert } from './api'
import { Bec, Gol, bani, ziua } from './ui'

function Card({ a }: { a: Alert }) {
  const [nota, setNota] = useState('')
  const [scrieNota, setScrieNota] = useState(false)
  const set = useSetAlertStatus()
  const deschisa = a.status === 'new' || a.status === 'seen'

  return (
    <li className="rounded-xl border border-[var(--linie)] bg-[var(--card)] p-4">
      <div className="flex items-start gap-3">
        <Bec nivel={a.severity} className="mt-1.5" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--text)]">{a.title}</p>
          <p className="mt-1 text-sm text-[var(--text-2)]">{a.message}</p>
          <p className="mt-2 text-xs text-[var(--text-3)]">
            {ziua(a.created_at)}
            {a.location_id ? ` · ${LOCATII[a.location_id] ?? `locația ${a.location_id}`}` : ''}
            {a.amount_ron != null ? ` · ${bani(a.amount_ron)}` : ''}
          </p>

          {!deschisa && (
            <p className="mt-2 text-xs text-[var(--text-2)]">
              {a.status === 'resolved' ? 'Rezolvată' : 'Ignorată'}
              {a.acknowledged_by ? ` de ${a.acknowledged_by}` : ''}
              {a.resolution_note ? ` — ${a.resolution_note}` : ''}
            </p>
          )}

          {deschisa && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {a.status === 'new' && (
                <button
                  type="button"
                  disabled={set.isPending}
                  onClick={() => set.mutate({ id: a.id, status: 'seen' })}
                  className="rounded-md border border-[var(--linie)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)] disabled:opacity-50"
                >
                  Am văzut
                </button>
              )}
              <button
                type="button"
                disabled={set.isPending}
                onClick={() => setScrieNota((v) => !v)}
                className="rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-black/80 disabled:opacity-50"
              >
                Rezolvată
              </button>
              <button
                type="button"
                disabled={set.isPending}
                onClick={() => set.mutate({ id: a.id, status: 'dismissed' })}
                className="text-xs font-medium text-[var(--text-3)] hover:text-[var(--text)]"
              >
                Nu e o problemă
              </button>
            </div>
          )}

          {scrieNota && (
            <div className="mt-3">
              <textarea
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                rows={2}
                placeholder="Ce s-a făcut (opțional)"
                className="w-full rounded-md border border-[var(--linie)] p-2 text-sm"
              />
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={set.isPending}
                  onClick={() =>
                    set.mutate({ id: a.id, status: 'resolved', note: nota.trim() || undefined }, {
                      onSuccess: () => { setScrieNota(false); setNota('') },
                    })
                  }
                  className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-black/80 disabled:opacity-50"
                >
                  Salvează
                </button>
                <button
                  type="button"
                  onClick={() => setScrieNota(false)}
                  className="text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)]"
                >
                  Renunță
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
  )
}

export function AlertePage() {
  const [doarDeschise, setDoarDeschise] = useState(true)
  const { data, isLoading } = useAlerts(doarDeschise)

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-16 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text)]">Alerte</h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">Ce a găsit agentul și așteaptă o reacție.</p>
        </div>
        <button
          type="button"
          onClick={() => setDoarDeschise((v) => !v)}
          className="shrink-0 rounded-md border border-[var(--linie)] px-3 py-2 text-sm font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)]"
        >
          {doarDeschise ? 'Arată-le pe toate' : 'Doar cele deschise'}
        </button>
      </div>

      {isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}

      {!isLoading && (data ?? []).length === 0 && (
        <Gol text={doarDeschise ? 'Nicio alertă deschisă.' : 'Nicio alertă încă.'} />
      )}

      <ul className="mt-6 space-y-3">
        {(data ?? []).map((a) => <Card key={a.id} a={a} />)}
      </ul>
    </div>
  )
}
