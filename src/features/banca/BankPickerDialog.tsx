import { useState } from 'react'
import { useAspsps, useStartAuth, type Aspsp } from './api'

// Băncile la care firma are conturi. Restul listei (28 de poziții pentru România,
// multe fintech-uri) se vede doar dacă omul cere, ca să nu caute printre ele.
//
// Potrivirea e pe început de nume, nu pe egalitate: furnizorul listează băncile
// cu numele lor comercial complet, iar o bancă scrisă acolo „BRD - Groupe
// Société Générale" n-ar fi apărut deloc la o comparație exactă cu „BRD”.
const ALE_NOASTRE = ['Banca Transilvania', 'BRD', 'ING']

function eAnoastra(nume: string): boolean {
  const n = nume.trim().toLowerCase()
  return ALE_NOASTRE.some((x) => n.startsWith(x.toLowerCase()))
}

export function BankPickerDialog({ onClose }: { onClose: () => void }) {
  const [toate, setToate] = useState(false)
  const [ibanuri, setIbanuri] = useState('')
  const { data: aspsps, isLoading, error } = useAspsps(true)
  const startAuth = useStartAuth()

  const lista = (aspsps ?? []).filter((a) =>
    toate ? (a.psu_types ?? []).includes('business') : eAnoastra(a.name),
  )

  async function conecteaza(aspsp: Aspsp) {
    try {
      const url = await startAuth.mutateAsync({
        aspsp,
        ibans: ibanuri.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean),
      })
      window.location.href = url
    } catch {
      /* eroarea se afișează mai jos */
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[85svh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-[var(--card)] p-5 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text)]">Leagă o bancă</h2>
            <p className="mt-1 text-sm text-[var(--text-2)]">
              Te trimite pe site-ul băncii, unde aprobi tu accesul. Doar citire — nu se pot muta bani.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-[var(--text-2)] hover:text-[var(--text)]">
            Închide
          </button>
        </div>

        {isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă lista băncilor…</p>}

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

        {/* Transilvania a dat pe 8 dec 2026 două consimțăminte valabile și goale,
            deși conturile fuseseră bifate la ea pe site. A doua oară i-am cerut
            explicit conturile după IBAN — același rezultat, zero conturi. Deci
            câmpul ăsta NU rezolvă problema BT; o lăsăm fiindcă altă bancă poate
            avea nevoie de ea, dar fără să promitem că repară ceva. */}
        <label className="mt-5 block text-sm">
          <span className="block text-[var(--text-2)]">IBAN-uri (doar dacă banca le cere)</span>
          <textarea
            value={ibanuri}
            onChange={(e) => setIbanuri(e.target.value)}
            rows={2}
            placeholder="RO60BTRLRONCRT0504814901"
            className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2 font-mono text-sm"
          />
          <span className="mt-1 block text-xs text-[var(--text-3)]">
            Lasă gol. La ING și la BRD nu e nevoie. La Banca Transilvania am încercat și cu
            IBAN-urile scrise aici: banca dă tot acces „la nimic", deci nu ele sunt problema.
          </span>
        </label>

        <ul className="mt-5 space-y-2">
          {lista.map((a) => (
            <li key={a.name}>
              <button
                type="button"
                disabled={startAuth.isPending}
                onClick={() => void conecteaza(a)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--linie)] p-3 text-left hover:border-[var(--linie-tare)] disabled:opacity-50"
              >
                <span className="flex items-center gap-3">
                  {a.logo
                    ? <img src={a.logo} alt="" className="h-7 w-7 rounded object-contain" />
                    : <span className="h-7 w-7 rounded bg-black/[0.05]" />}
                  <span>
                    <span className="block text-sm font-medium text-[var(--text)]">{a.name}</span>
                    <span className="block text-xs text-[var(--text-2)]">
                      {a.maximum_consent_validity
                        ? `acces ${Math.round(a.maximum_consent_validity / 86400)} de zile`
                        : 'acces pe durată limitată'}
                      {a.beta && ' · integrare nouă'}
                    </span>
                  </span>
                </span>
                <span className="text-sm text-[var(--text-3)]">→</span>
              </button>
            </li>
          ))}
        </ul>

        {!isLoading && !error && (
          <button
            type="button"
            onClick={() => setToate((v) => !v)}
            className="mt-4 text-sm font-medium text-[var(--text-2)] hover:text-[var(--text)]"
          >
            {toate ? 'Arată doar băncile noastre' : 'Arată toate băncile cu conturi de firmă'}
          </button>
        )}

        <p className="mt-5 border-t border-[var(--linie)] pt-4 text-xs text-[var(--text-3)]">
          ProCredit nu e acoperit de furnizorul nostru de open banking, iar contul de trezorerie
          nu are open banking deloc — pentru ele rămâne extrasul manual. Banca Transilvania dă
          consimțământ valabil, dar fără niciun cont; e la ei, nu la noi.
        </p>
      </div>
    </div>
  )
}
