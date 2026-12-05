import { useState } from 'react'
import { useAspsps, useStartAuth, type Aspsp } from './api'

// Băncile la care firma are conturi. Restul listei (28 de poziții pentru România,
// multe fintech-uri) se vede doar dacă omul cere, ca să nu caute printre ele.
const ALE_NOASTRE = ['Banca Transilvania', 'BRD', 'ING']

export function BankPickerDialog({ onClose }: { onClose: () => void }) {
  const [toate, setToate] = useState(false)
  const { data: aspsps, isLoading, error } = useAspsps(true)
  const startAuth = useStartAuth()

  const lista = (aspsps ?? []).filter((a) =>
    toate ? (a.psu_types ?? []).includes('business') : ALE_NOASTRE.includes(a.name),
  )

  async function conecteaza(aspsp: Aspsp) {
    try {
      const url = await startAuth.mutateAsync({ aspsp })
      window.location.href = url
    } catch {
      /* eroarea se afișează mai jos */
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[85svh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Leagă o bancă</h2>
            <p className="mt-1 text-sm text-gray-500">
              Te trimite pe site-ul băncii, unde aprobi tu accesul. Doar citire — nu se pot muta bani.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-gray-500 hover:text-gray-900">
            Închide
          </button>
        </div>

        {isLoading && <p className="mt-6 text-sm text-gray-500">Se încarcă lista băncilor…</p>}

        {error && (
          <p className="mt-6 rounded-md bg-red-50 p-3 text-sm text-red-700">
            Nu am putut lua lista băncilor: {String((error as Error).message)}
          </p>
        )}

        {startAuth.error && (
          <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700">
            {String((startAuth.error as Error).message)}
          </p>
        )}

        <ul className="mt-5 space-y-2">
          {lista.map((a) => (
            <li key={a.name}>
              <button
                type="button"
                disabled={startAuth.isPending}
                onClick={() => void conecteaza(a)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 text-left hover:border-gray-900 disabled:opacity-50"
              >
                <span className="flex items-center gap-3">
                  {a.logo
                    ? <img src={a.logo} alt="" className="h-7 w-7 rounded object-contain" />
                    : <span className="h-7 w-7 rounded bg-gray-100" />}
                  <span>
                    <span className="block text-sm font-medium text-gray-900">{a.name}</span>
                    <span className="block text-xs text-gray-500">
                      {a.maximum_consent_validity
                        ? `acces ${Math.round(a.maximum_consent_validity / 86400)} de zile`
                        : 'acces pe durată limitată'}
                      {a.beta && ' · integrare nouă'}
                    </span>
                  </span>
                </span>
                <span className="text-sm text-gray-400">→</span>
              </button>
            </li>
          ))}
        </ul>

        {!isLoading && !error && (
          <button
            type="button"
            onClick={() => setToate((v) => !v)}
            className="mt-4 text-sm font-medium text-gray-500 hover:text-gray-900"
          >
            {toate ? 'Arată doar băncile noastre' : 'Arată toate băncile cu conturi de firmă'}
          </button>
        )}

        <p className="mt-5 border-t border-gray-100 pt-4 text-xs text-gray-400">
          ProCredit nu e acoperit de furnizorul nostru de open banking — pentru contul de acolo
          rămâne extrasul manual.
        </p>
      </div>
    </div>
  )
}
