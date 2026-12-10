// Creditele, scrise de ei. Băncile nu le dau prin PSD2, iar trei din patru
// nici măcar nu sunt legate.

import { useState } from 'react'
import { NUME_FEL, useCredite, useSalveazaCredit, useStergeCredit, useSumaTrasaING, type Credit, type FelCredit } from './api'
import { BANCI } from './api'
import { DATORII, useAccounts, useInstitutions } from '../banca/api'

const nr2 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const bani = (v: number | null) => (v == null ? '—' : `${nr2.format(v)} lei`)
const data = (d: string | null) => (d ? d.split('-').reverse().join('.') : '—')

const GOL = {
  bank: 'BT', kind: 'credit_termen_lung' as FelCredit, label: '', account_id: '',
  limit_amount: '', balance: '', balance_date: '', monthly_payment: '',
  due_day: '', interest: '', note: '',
}

export function CrediteForm() {
  const { data: credite, isLoading } = useCredite()
  const conturi = useAccounts()
  const institutii = useInstitutions()
  const salveaza = useSalveazaCredit()
  const sterge = useStergeCredit()
  const trasaING = useSumaTrasaING()
  const [deschis, setDeschis] = useState(false)
  const [id, setId] = useState<string | null>(null)
  const [deSters, setDeSters] = useState<string | null>(null)
  const [f, setF] = useState(GOL)

  const numar = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))

  const numeleBancii = (idInstitutie: string) =>
    (institutii.data ?? []).find((i) => i.id === idInstitutie)?.name ?? 'bancă'

  // Linia ING nu mai are sold scris de mână: suma trasă vine din metricul
  // `credit_line_drawn` al agentului, iar dacă acela lipsește ori e mai vechi
  // decât sincronizarea, se deduce din soldul primit de la bancă (vezi
  // useSumaTrasaING). Un câmp pe care l-ar completa cineva ar însemna o a
  // treia cifră, care n-ar fi folosită nicăieri și ar deruta.
  //
  // Celelalte credite rămân scrise de om: băncile nu le dau prin PSD2.
  const automata = f.bank === 'ING' && f.kind === 'linie_credit'
  const eLiniaAutomata = (c: Credit) => c.bank === 'ING' && c.kind === 'linie_credit'

  function incepe(c?: Credit) {
    setId(c?.id ?? null)
    setF(c ? {
      bank: c.bank, kind: c.kind, label: c.label ?? '',
      account_id: c.account_id ?? '',
      limit_amount: c.limit_amount?.toString() ?? '',
      balance: c.balance?.toString() ?? '',
      balance_date: c.balance_date ?? '',
      monthly_payment: c.monthly_payment?.toString() ?? '',
      due_day: c.due_day?.toString() ?? '',
      interest: c.interest ?? '', note: c.note ?? '',
    } : GOL)
    setDeschis(true)
  }

  return (
    <section className="mt-9">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">Credite</h2>
      <p className="mt-1 text-sm text-[var(--text-2)]">
        Soldurile nu vin din extrase — băncile nu le dau. Fiecare poartă data lui, ca să se vadă
        cât e de vechi.
      </p>

      <button
        type="button"
        onClick={() => (deschis ? setDeschis(false) : incepe())}
        className="mt-3 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white"
      >
        {deschis ? 'Renunță' : 'Adaugă un credit'}
      </button>

      {deschis && (
        <div className="mt-3 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Banca</span>
              <select value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })}
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2">
                {BANCI.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Tip</span>
              <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as FelCredit })}
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2">
                {(Object.keys(NUME_FEL) as FelCredit[]).map((k) => (
                  <option key={k} value={k}>{NUME_FEL[k]}</option>
                ))}
              </select>
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="block text-[var(--text-2)]">Nume (cum apare în aplicație)</span>
              <input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })}
                placeholder="ex. BT · credit investiții"
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="block text-[var(--text-2)]">Contul liniei</span>
              <select value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2">
                <option value="">— niciunul —</option>
                {(conturi.data ?? [])
                  .filter((a) => !DATORII.includes(a.account_type))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {numeleBancii(a.institution_id)} · {a.name}
                      {a.iban ? ` ···${a.iban.slice(-4)}` : ''}
                    </option>
                  ))}
              </select>
              <span className="mt-1 block text-xs text-[var(--text-3)]">
                Doar la linie de credit: partea netrasă se scade din acest cont, pentru fondurile
                proprii. Lăsat gol, nu se scade de nicăieri — mai bine decât din contul greșit.
              </span>
            </label>
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Limită (lei)</span>
              <input inputMode="decimal" value={f.limit_amount} onChange={(e) => setF({ ...f, limit_amount: e.target.value })}
                placeholder="doar la linie de credit"
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
            </label>
            {automata ? (
              <p className="text-sm text-[var(--text-2)] sm:col-span-2">
                Suma trasă din linia ING se ia automat: din cifra pe care agentul o trimite în
                fiecare dimineață pentru ziua de ieri, iar dacă aceea lipsește, din limită minus
                soldul primit de la bancă. Nu se mai scrie de mână.
              </p>
            ) : (
              <>
                <label className="text-sm">
                  <span className="block text-[var(--text-2)]">Sold (lei)</span>
                  <input inputMode="decimal" value={f.balance} onChange={(e) => setF({ ...f, balance: e.target.value })}
                    className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
                </label>
                <label className="text-sm">
                  <span className="block text-[var(--text-2)]">La data de</span>
                  <input type="date" value={f.balance_date} onChange={(e) => setF({ ...f, balance_date: e.target.value })}
                    className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
                </label>
              </>
            )}
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Rată lunară (lei)</span>
              <input inputMode="decimal" value={f.monthly_payment} onChange={(e) => setF({ ...f, monthly_payment: e.target.value })}
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Ziua scadenței</span>
              <input inputMode="numeric" value={f.due_day} onChange={(e) => setF({ ...f, due_day: e.target.value })}
                placeholder="1–31"
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="block text-[var(--text-2)]">Dobândă</span>
              <input value={f.interest} onChange={(e) => setF({ ...f, interest: e.target.value })}
                placeholder="ex. ROBOR 3M + 2,5%"
                className="mt-1 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2" />
            </label>
          </div>
          <textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} rows={2}
            placeholder="Observații"
            className="mt-3 w-full rounded-md border border-[var(--linie-tare)] px-3 py-2 text-sm" />
          <button
            type="button"
            disabled={salveaza.isPending}
            onClick={() => salveaza.mutate({
              ...(id ? { id } : {}),
              bank: f.bank, kind: f.kind,
              label: f.label.trim() || null,
              account_id: f.account_id || null,
              limit_amount: numar(f.limit_amount),
              // Linia automată nu păstrează sold scris: lăsat în bază, ar fi o
              // a doua cifră, tăcută și veche, pe care ar citi-o cine nu știe.
              balance: automata ? null : numar(f.balance),
              balance_date: automata ? null : (f.balance_date || null),
              monthly_payment: numar(f.monthly_payment),
              due_day: numar(f.due_day),
              interest: f.interest.trim() || null,
              note: f.note.trim() || null,
            }, { onSuccess: () => setDeschis(false) })}
            className="mt-3 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Salvează
          </button>
        </div>
      )}

      {isLoading && <p className="mt-3 text-sm text-[var(--text-2)]">Se încarcă…</p>}

      <ul className="mt-3 space-y-2">
        {(credite ?? []).map((c) => (
          <li key={c.id} className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-medium">
                {c.label ?? `${c.bank} · ${NUME_FEL[c.kind]}`}
              </p>
              <p className="cifre text-sm font-semibold">
                {eLiniaAutomata(c) ? bani(trasaING.valoare) : bani(c.balance)}
              </p>
            </div>
            <p className="mt-1 text-xs text-[var(--text-3)]">
              {NUME_FEL[c.kind]}
              {eLiniaAutomata(c)
                ? ` · ${trasaING.sursa === 'sold' ? 'calculat din sold' : `din raportul agentului${trasaING.zi ? ` pentru ${data(trasaING.zi)}` : ''}`}`
                : ` · la ${data(c.balance_date)}`}
              {c.limit_amount != null && ` · limită ${bani(c.limit_amount)}`}
              {c.monthly_payment != null && ` · rată ${bani(c.monthly_payment)}`}
              {c.due_day != null && ` · scadența ziua ${c.due_day}`}
              {c.interest && ` · ${c.interest}`}
              {c.kind === 'linie_credit' && (
                c.account_id
                  ? ` · pe contul ${(conturi.data ?? []).find((a) => a.id === c.account_id)?.name ?? 'necunoscut'}`
                  : ' · fără cont legat'
              )}
            </p>
            {c.note && <p className="mt-1 text-sm text-[var(--text-2)]">{c.note}</p>}
            <div className="mt-2 flex gap-3">
              <button type="button" onClick={() => incepe(c)}
                className="text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)]">Schimbă</button>
              {/* Ștergerea cerea un singur clic, fără nicio întrebare. Pe
                  10.12.2026 linia de credit ING a dispărut din bază fără ca
                  cineva să fi vrut asta, iar efectul e tăcut și mare: fără ea,
                  linia netrasă nu se mai scade și fondurile proprii sar cu
                  până la 500.000 de lei. Deci se cere confirmarea. */}
              {deSters === c.id ? (
                <>
                  <button type="button" disabled={sterge.isPending}
                    onClick={() => sterge.mutate(c.id, { onSettled: () => setDeSters(null) })}
                    className="text-xs font-medium text-[var(--grav-text)] disabled:opacity-50">
                    {sterge.isPending ? 'Se șterge…' : 'Sigur? Șterge'}
                  </button>
                  <button type="button" onClick={() => setDeSters(null)}
                    className="text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)]">Renunță</button>
                </>
              ) : (
                <button type="button" onClick={() => setDeSters(c.id)}
                  className="text-xs font-medium text-[var(--text-3)] hover:text-[var(--grav-text)]">Șterge</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
