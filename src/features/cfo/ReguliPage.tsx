import { useState } from 'react'
import { useContextRules, useSaveRule, type ContextRule } from './api'
import { Gol } from './ui'

function Rand({ r }: { r: ContextRule }) {
  const [editez, setEditez] = useState(false)
  const [text, setText] = useState(r.value)
  const salveaza = useSaveRule()

  return (
    <li className={`rounded-lg border p-4 ${r.active ? 'border-gray-200 bg-white' : 'border-gray-200 bg-gray-50'}`}>
      {editez ? (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            className="w-full rounded-md border border-gray-200 p-2 text-sm"
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={salveaza.isPending || !text.trim()}
              onClick={() =>
                salveaza.mutate({ key: r.key, value: text.trim(), active: r.active }, {
                  onSuccess: () => setEditez(false),
                })
              }
              className="rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700 disabled:opacity-50"
            >
              Salvează
            </button>
            <button
              type="button"
              onClick={() => { setEditez(false); setText(r.value) }}
              className="text-xs font-medium text-gray-500 hover:text-gray-900"
            >
              Renunță
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={`text-sm ${r.active ? 'text-gray-700' : 'text-gray-400 line-through'}`}>{r.value}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="text-xs text-gray-400">pusă de {r.added_by}</span>
            <button
              type="button"
              onClick={() => setEditez(true)}
              className="text-xs font-medium text-gray-500 hover:text-gray-900"
            >
              Schimbă
            </button>
            <button
              type="button"
              disabled={salveaza.isPending}
              onClick={() => salveaza.mutate({ key: r.key, value: r.value, active: !r.active })}
              className="text-xs font-medium text-gray-400 hover:text-gray-900 disabled:opacity-50"
            >
              {r.active ? 'Oprește' : 'Pornește la loc'}
            </button>
          </div>
        </>
      )}
    </li>
  )
}

export function ReguliPage() {
  const { data, isLoading } = useContextRules()
  const [cheie, setCheie] = useState('')
  const [valoare, setValoare] = useState('')
  const salveaza = useSaveRule()

  return (
    <div className="mx-auto max-w-3xl p-4 pb-16">
      <h1 className="text-xl font-semibold text-gray-900">Reguli pentru agent</h1>
      <p className="mt-1 text-sm text-gray-500">
        Faptele pe care le-ați confirmat voi. Agentul le citește înainte de fiecare rulare, și ce
        scrie aici bate ce deduce el singur din cifre.
      </p>

      <div className="mt-5 rounded-lg border border-gray-200 bg-white p-4">
        <p className="text-sm font-medium text-gray-900">Adaugă o regulă</p>
        <input
          value={cheie}
          onChange={(e) => setCheie(e.target.value.replace(/\s+/g, '_').toLowerCase())}
          placeholder="nume scurt, de ex. comision_tazz"
          className="mt-2 w-full rounded-md border border-gray-200 p-2 text-sm"
        />
        <textarea
          value={valoare}
          onChange={(e) => setValoare(e.target.value)}
          rows={3}
          placeholder="Regula, în cuvintele tale. De ex.: Comisionul Tazz e 24% plus TVA și se reține automat."
          className="mt-2 w-full rounded-md border border-gray-200 p-2 text-sm"
        />
        <button
          type="button"
          disabled={salveaza.isPending || !cheie.trim() || !valoare.trim()}
          onClick={() =>
            salveaza.mutate({ key: cheie.trim(), value: valoare.trim() }, {
              onSuccess: () => { setCheie(''); setValoare('') },
            })
          }
          className="mt-3 rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
        >
          Adaugă
        </button>
      </div>

      {isLoading && <p className="mt-6 text-sm text-gray-500">Se încarcă…</p>}
      {!isLoading && (data ?? []).length === 0 && <Gol text="Nicio regulă încă." />}

      <ul className="mt-5 space-y-3">
        {(data ?? []).map((r) => <Rand key={r.key} r={r} />)}
      </ul>
    </div>
  )
}
