// Registrul de casă / de avansuri: mișcările în ordine, cu soldul după fiecare.

import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { LOCATII } from '../cfo/api'
import { scurtRon } from '../cfo/Casete'
import { Gol } from '../cfo/ui'
import { azi, cuZile } from '../metrici/api'
import {
  cuSolduri, NUME_TIP, ordoneaza, useMiscari, useSolduriInitiale,
  type Registru, type StareMiscare,
} from './api'

const nr2 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function suma(v: number): string {
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${nr2.format(Math.abs(v))}`
}

function ziScurta(zi: string): string {
  return `${zi.slice(8, 10)}.${zi.slice(5, 7)}`
}

const PERIOADE = [
  { cheie: '30', nume: '30 de zile' },
  { cheie: '90', nume: '90 de zile' },
  { cheie: 'tot', nume: 'Tot' },
]

export function RegistruPage() {
  const { registru } = useParams<{ registru: string }>()
  const reg: Registru = registru === 'avansuri' ? 'avansuri' : 'casa'
  const [params, setParams] = useSearchParams()

  const [perioada, setPerioada] = useState('90')
  const [stare, setStare] = useState<StareMiscare | 'toate'>('toate')
  const locatieParam = params.get('locatie')
  const locatie = locatieParam ? Number(locatieParam) : null

  const miscari = useMiscari(reg)
  const solduri = useSolduriInitiale()

  const toate = useMemo(
    () => cuSolduri(miscari.data ?? [], solduri.data ?? [], reg).sort(ordoneaza).reverse(),
    [miscari.data, solduri.data, reg],
  )

  const de_la = perioada === 'tot' ? '0000-01-01' : cuZile(azi(), -Number(perioada))
  const lista = toate.filter((m) =>
    m.day >= de_la
    && (locatie == null || m.location_id === locatie)
    && (stare === 'toate' || m.status === stare))

  // Soldul inițial al registrului, pentru locația aleasă sau pentru amândouă.
  const soldurileMele = (solduri.data ?? []).filter(
    (s) => s.register === reg && (locatie == null || s.location_id === locatie))
  const nesetate = (locatie == null ? [1, 2] : [locatie]).filter(
    (l) => !soldurileMele.some((s) => s.location_id === l))

  const intrari = lista.filter((m) => m.amount > 0).reduce((s, m) => s + m.amount, 0)
  const iesiri = lista.filter((m) => m.amount < 0).reduce((s, m) => s + m.amount, 0)
  const deLamurit = lista.filter((m) => m.status === 'de_lamurit').length

  // Soldul are sens pe un singur registru. Cu ambele locații afișate, coloana
  // ar sări între două solduri diferite și ar părea că banii apar și dispar.
  const unSingurRegistru = locatie != null
  const soldFinal = unSingurRegistru ? (lista.find((m) => m.sold != null)?.sold ?? null) : null
  const soldInitial = unSingurRegistru && nesetate.length === 0
    ? soldurileMele.reduce((s, x) => s + x.amount, 0)
    : null

  const titlu = reg === 'casa' ? 'Registru de casă' : 'Registru de avansuri'

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <Link to="/banca" className="text-sm text-[var(--text-2)] underline hover:text-[var(--text)]">
        ← Bănci &amp; cash
      </Link>
      <h1 className="mt-3 text-xl font-semibold tracking-tight">{titlu}</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">
        {reg === 'casa'
          ? 'Fiecare leu intrat și ieșit din casă, cu document sau fără.'
          : 'Bani dați din casă pentru care încă nu există chitanță.'}
      </p>

      {/* Capul de pagină: cât era, cât a intrat, cât a ieșit, cât e. */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { e: 'Sold inițial', v: soldInitial == null ? null : `${scurtRon(soldInitial)} lei`,
            lipsa: unSingurRegistru ? 'nesetat' : 'alege o locație' },
          { e: 'Intrări', v: `${scurtRon(intrari)} lei` },
          { e: 'Ieșiri', v: `${scurtRon(Math.abs(iesiri))} lei` },
          { e: 'Sold final', v: soldFinal == null ? null : `${scurtRon(soldFinal)} lei`,
            lipsa: unSingurRegistru ? 'nesetat' : 'alege o locație' },
        ].map((x: { e: string; v: string | null; lipsa?: string }) => (
          <div key={x.e} className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5">
            <p className="text-[13px] text-[var(--text-2)]">{x.e}</p>
            <p className={`cifre mt-1 text-xl font-semibold ${x.v == null ? 'text-[var(--text-3)]' : ''}`}>
              {x.v ?? x.lipsa ?? 'nesetat'}
            </p>
          </div>
        ))}
      </div>

      {!unSingurRegistru && (
        <p className="mt-3 text-sm text-[var(--text-2)]">
          Fiecare locație are registrul ei. Alege una ca să vezi soldul după fiecare mișcare.
        </p>
      )}

      {unSingurRegistru && nesetate.length > 0 && (
        <p className="mt-3 rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-3 text-sm text-[var(--text-2)]">
          <strong className="font-medium">Sold inițial nesetat</strong> pentru{' '}
          {nesetate.map((l) => LOCATII[l] ?? `locația ${l}`).join(' și ')}. Până îl scrieți,
          registrul arată doar mișcările, fără soldul de după fiecare.{' '}
          <Link to="/tinte" className="underline">Pune-l aici</Link>.
        </p>
      )}

      {deLamurit > 0 && (
        <p className="mt-3 text-sm font-semibold text-[var(--atentie-text)]">
          {deLamurit} {deLamurit === 1 ? 'mișcare e' : 'mișcări sunt'} de lămurit.
        </p>
      )}

      {/* Filtre */}
      <div className="mt-5 flex flex-wrap gap-2">
        <select
          value={locatieParam ?? ''}
          onChange={(e) => {
            if (e.target.value) params.set('locatie', e.target.value)
            else params.delete('locatie')
            setParams(params, { replace: true })
          }}
          className="rounded-md border border-[var(--linie-tare)] px-3 py-1.5 text-sm"
        >
          <option value="">Ambele locații</option>
          <option value="1">Astur</option>
          <option value="2">Drunken Rat</option>
        </select>

        <select value={perioada} onChange={(e) => setPerioada(e.target.value)}
          className="rounded-md border border-[var(--linie-tare)] px-3 py-1.5 text-sm">
          {PERIOADE.map((p) => <option key={p.cheie} value={p.cheie}>{p.nume}</option>)}
        </select>

        <select value={stare} onChange={(e) => setStare(e.target.value as StareMiscare | 'toate')}
          className="rounded-md border border-[var(--linie-tare)] px-3 py-1.5 text-sm">
          <option value="toate">Orice stare</option>
          <option value="verificat">Verificate</option>
          <option value="de_lamurit">De lămurit</option>
        </select>
      </div>

      {miscari.isLoading && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}
      {!miscari.isLoading && lista.length === 0 && (
        <Gol text="Nicio mișcare în perioada și filtrele alese." />
      )}

      {lista.length > 0 && (
        <div className="mt-5 overflow-x-auto rounded-[14px] border border-[var(--linie)] bg-[var(--card)]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--linie)] text-left text-[13px] text-[var(--text-2)]">
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">Când</th>
                <th className="px-3 py-2.5 font-medium">Ce</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">Sumă</th>
                {unSingurRegistru && (
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">Sold</th>
                )}
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">Doc.</th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">Sursă</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((m) => (
                <tr key={m.entry_key} className="border-b border-[var(--linie)] align-top last:border-0">
                  <td className="cifre whitespace-nowrap px-3 py-2.5 text-[var(--text-2)]">
                    {ziScurta(m.day)}
                    {m.time && <span className="ml-1 text-[var(--text-3)]">{m.time.slice(0, 5)}</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="block">{m.description || NUME_TIP[m.type]}</span>
                    <span className="mt-0.5 block text-xs text-[var(--text-3)]">
                      {NUME_TIP[m.type]} · {LOCATII[m.location_id] ?? `locația ${m.location_id}`}
                      {m.status === 'de_lamurit' && (
                        <span className="ml-1 font-semibold text-[var(--atentie-text)]">· de lămurit</span>
                      )}
                    </span>
                    {m.note && <span className="mt-0.5 block text-xs text-[var(--text-2)]">{m.note}</span>}
                  </td>
                  <td className={`cifre whitespace-nowrap px-3 py-2.5 text-right font-semibold ${
                    m.amount > 0 ? 'text-[var(--bun-text)]' : ''
                  }`}>
                    {suma(m.amount)}
                  </td>
                  {unSingurRegistru && (
                    <td className="cifre whitespace-nowrap px-3 py-2.5 text-right text-[var(--text-2)]">
                      {m.sold == null ? '—' : nr2.format(m.sold)}
                    </td>
                  )}
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {m.has_document
                      ? (m.evidence_url
                          ? <a href={m.evidence_url} target="_blank" rel="noopener noreferrer"
                              className="underline underline-offset-4">poză</a>
                          : <span className="text-[var(--text-2)]">da</span>)
                      : <span className="text-[var(--atentie-text)]">nu</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-[var(--text-3)]">
                    {m.source === 'symbai' ? 'Symbai' : 'WhatsApp'}
                    {m.posted_by && ` · ${m.posted_by}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
