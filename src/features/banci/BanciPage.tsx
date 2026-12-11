// Tabul Bănci, pe niveluri.
//
//   Bănci            → trei casete: Bănci, Cash total, Avansuri
//   Bănci › Conturi  → o casetă pe bancă
//   Bănci › Conturi › ING → extrasul contului
//   Bănci › Cash     → Cash Astur, Cash Drunken Rat → registrul lor
//   Bănci › Avansuri → la fel
//
// Nivelurile sunt rute, nu stări locale: butonul „înapoi" al telefonului
// trebuie să urce un nivel, nu să iasă din aplicație.

import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { DATORII, useAccounts, useFinishAuth, useInstitutions, useRecitesteConturi, useSync, useTranzactiiCont } from '../banca/api'
import { BankPickerDialog } from '../banca/BankPickerDialog'
import { ContManualDialog } from '../banca/ContManualDialog'
import { LOCATII } from '../cfo/api'
import { scurtRon } from '../cfo/Casete'
import { FluxBani } from '../dashboard/FluxBani'
import { useFluxZilnic } from '../dashboard/api'
import { ultima, useMetrici } from '../metrici/api'
import { METRICI_FOLOSITE } from '../taburi/config'
import { RaportBanci } from './RaportBanci'
import {
  BANCI, CULOARE_STARE, disponibilPeLinie, fonduriCont, linieDeCredit, NUME_FEL, rataEInPericol,
  stareaLegaturii, useCredite, useFonduriProprii, useSumaTrasaING, type Credit,
} from './api'
import { SumaTrasaText } from './SumaTrasa'

const nr2 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function lei(v: number | null | undefined): string {
  return v == null ? '—' : `${scurtRon(v)} lei`
}
function leiExact(v: number | null | undefined): string {
  return v == null ? '—' : `${nr2.format(v)} lei`
}
function dataRo(d: string | null | undefined): string {
  return d ? d.split('-').reverse().join('.') : '—'
}

// ---------- bucăți comune ----------

function Fir({ bucati }: { bucati: { nume: string; to?: string }[] }) {
  return (
    <p className="text-sm text-[var(--text-2)]">
      {bucati.map((b, i) => (
        <span key={i}>
          {i > 0 && <span className="mx-1.5 text-[var(--text-3)]">›</span>}
          {b.to
            ? <Link to={b.to} className="underline underline-offset-4 hover:text-[var(--text)]">{b.nume}</Link>
            : <span className="font-medium text-[var(--text)]">{b.nume}</span>}
        </span>
      ))}
    </p>
  )
}

function Cap({ titlu, fir, inapoi }: { titlu: string; fir: { nume: string; to?: string }[]; inapoi?: string }) {
  return (
    <>
      <Fir bucati={fir} />
      <div className="mt-1 flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{titlu}</h1>
        {inapoi && (
          <Link to={inapoi} className="text-sm text-[var(--text-2)] underline underline-offset-4 hover:text-[var(--text)]">
            ← înapoi
          </Link>
        )}
      </div>
    </>
  )
}

function Caseta({
  titlu, to, banda, children, subsol,
}: {
  titlu: string; to?: string; banda?: string; children: React.ReactNode; subsol?: React.ReactNode
}) {
  // Coloană flexibilă, cu nota de subsol împinsă jos: pe un rând, toate
  // casetele au aceeași înălțime, iar notele se aliniază între ele.
  const continut = (
    <>
      <p className="flex items-baseline justify-between gap-3 text-[13px] text-[var(--text-2)]">
        <span>{titlu}</span>
        {to && <span className="shrink-0 text-xs text-[var(--text-3)]">deschide ›</span>}
      </p>
      {children}
      {subsol && <p className="mt-auto pt-2.5 text-xs text-[var(--text-3)]">{subsol}</p>}
    </>
  )
  const clase = 'flex h-full w-full flex-col px-4 py-4 pl-5'
  return (
    <li className="relative flex overflow-hidden rounded-[14px] border border-[var(--linie)] bg-[var(--card)] transition-colors hover:border-[var(--linie-tare)]">
      {banda && (
        <span aria-hidden className="absolute bottom-3.5 left-0 top-3.5 w-1 rounded-r" style={{ background: banda }} />
      )}
      {to ? <Link to={to} className={clase}>{continut}</Link> : <div className={clase}>{continut}</div>}
    </li>
  )
}

function Cifra({ eticheta, valoare, slab }: { eticheta?: string; valoare: string; slab?: boolean }) {
  return (
    <div className="mt-2 first:mt-1.5">
      {eticheta && <p className="text-xs text-[var(--text-3)]">{eticheta}</p>}
      <p className={`cifre text-[28px] font-bold leading-none tracking-tight ${slab ? 'text-[var(--text-3)]' : ''}`}>
        {valoare}
      </p>
    </div>
  )
}

function Rand({ e, v, slab }: { e: string; v: string; slab?: boolean }) {
  return (
    <p className="mt-1.5 flex items-baseline justify-between gap-3 text-sm">
      <span className="text-[var(--text-2)]">{e}</span>
      <span className={`cifre ${slab ? 'text-[var(--text-3)]' : 'font-medium'}`}>{v}</span>
    </p>
  )
}

// ---------- date comune celor trei niveluri ----------

function useBani() {
  const institutii = useInstitutions()
  const conturi = useAccounts()
  const credite = useCredite()
  const metrici = useMetrici(METRICI_FOLOSITE)
  const proprii = useFonduriProprii()
  const trasaING = useSumaTrasaING()

  const m = metrici.data ?? []
  const curente = (conturi.data ?? []).filter(
    (a) => a.currency === 'RON' && !DATORII.includes(a.account_type),
  )

  // Fonduri proprii = NUMAI banii firmei, calculate într-un singur loc (vezi
  // useFonduriProprii): Acasă și tabul Bănci trebuie să spună același lucru.
  const fonduriProprii = proprii.valoare

  // Creditele includ și cât e tras din linie. La linia ING cifra nu mai stă în
  // `balance` — acolo e null de când câmpul manual a dispărut — deci se ia de
  // unde e acum, altfel totalul ar scădea tăcut cu suma trasă.
  const totalCredite = (credite.data ?? []).reduce(
    (s, c) => s + (c.id === trasaING.linie?.id ? (trasaING.valoare ?? 0) : (c.balance ?? 0)), 0,
  )
  // Suma ratelor, cu dobânzi și comisioane. E cifra care se compară cu cash-ul:
  // soldul creditului spune cât datorezi, rata spune cât trebuie să ai luna asta.
  const ratePeLuna = (credite.data ?? []).reduce((s, c) => s + (c.monthly_payment ?? 0), 0)
  const deConfirmat = BANCI.some((nume) => {
    const credite_ = (credite.data ?? []).filter((c) => c.bank === nume)
    const l = linieDeCredit(credite_)
    if (l == null || l.limit_amount == null) return false
    // La ING suma trasă vine automat; la o linie viitoare, tot din cifra scrisă.
    return l.id === trasaING.linie?.id ? trasaING.valoare != null : l.balance != null
  })

  const cash = [1, 2].map((l) => ultima(m, 'cash_on_hand', l)?.valoare ?? null)
  const avansuri = [1, 2].map((l) => ultima(m, 'advances_balance', l)?.valoare ?? null)
  const total = (peLocatii: (number | null)[], metric: string) =>
    peLocatii.some((x) => x != null)
      ? peLocatii.reduce((s: number, x) => s + (x ?? 0), 0)
      : ultima(m, metric, null)?.valoare ?? null

  return {
    institutii, conturi, credite, curente, fonduriProprii, totalCredite, ratePeLuna, deConfirmat,
    trasaING, cash, avansuri,
    cashTotal: total(cash, 'cash_on_hand'),
    avansuriTotal: total(avansuri, 'advances_balance'),
    seIncarca: institutii.isLoading || conturi.isLoading || credite.isLoading,
  }
}

// Ce știm despre o bancă: conturile ei, creditele ei, cât de proaspăt e extrasul.
function despreBanca(nume: string, d: ReturnType<typeof useBani>) {
  const institutie = (d.institutii.data ?? []).find(
    (i) => i.name.toUpperCase().includes(nume.toUpperCase()),
  )
  const conturi = institutie
    ? d.curente.filter((a) => a.institution_id === institutie.id)
    : []
  const credite = (d.credite.data ?? []).filter((c) => c.bank === nume)
  const stare = stareaLegaturii(institutie?.last_synced_at)
  const soldAfisat = conturi.reduce((s, a) => s + (a.current_balance ?? 0), 0)
  const linie = linieDeCredit(credite)
  // La linia ING suma trasă vine din metricul agentului; la oricare alta
  // rămâne cifra scrisă de om.
  const trasa = linie && linie.id === d.trasaING.linie?.id ? d.trasaING.valoare : null
  const folosit = trasa ?? linie?.balance ?? null
  const fonduri = fonduriCont(soldAfisat, linie, folosit)
  // Disponibilul pe linie = limită − trasă. NU din sold: XPCD-ul ING scade
  // deja plăți programate și autorizări de card nedecontate.
  const disponibilLinie = disponibilPeLinie(linie?.limit_amount ?? null, folosit)
  return {
    institutie, conturi, credite, stare, soldAfisat, fonduri, linie, disponibilLinie, folosit,
  }
}

// ---------- nivelul 1 ----------

export function BanciNivel1() {
  const d = useBani()
  const nelegate = BANCI.filter((b) => despreBanca(b, d).stare === 'nelegat')
  const liniaING = (d.credite.data ?? []).find((c) => c.bank === 'ING' && c.kind === 'linie_credit')
  const trasa = useSumaTrasaING()
  // Incompletă acum înseamnă altceva: nu „n-a scris nimeni cifra", ci nu avem
  // nici metricul agentului, nici limita plus soldul din care s-ar deduce.
  const liniaIncompleta = liniaING != null && trasa.valoare == null

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <Cap titlu="Bănci" fir={[{ nume: 'Bănci' }]} />

      <RaportBanci />

      <h2 className="mt-7 text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
        Tabloul conturilor
      </h2>
      <ul className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Caseta
          titlu="Bănci"
          to="/banca/conturi"
          banda={CULOARE_STARE[nelegate.length === BANCI.length ? 'nelegat' : nelegate.length ? 'vechi' : 'proaspat']}
          subsol={nelegate.length > 0 ? `${nelegate.join(', ')} ${nelegate.length === 1 ? 'nelegată' : 'nelegate'}` : undefined}
        >
          <Cifra eticheta="Fonduri proprii" valoare={lei(d.fonduriProprii)} />
          <Cifra eticheta="Credite" valoare={lei(d.totalCredite)} />
          {d.ratePeLuna > 0 && (
            <p className="mt-1.5 text-sm text-[var(--text-2)]">
              Rate pe lună: <span className="cifre font-medium text-[var(--text)]">~{scurtRon(d.ratePeLuna)} lei</span>
            </p>
          )}
        </Caseta>

        <Caseta titlu="Cash total" to="/banca/cash" banda={CULOARE_STARE.proaspat}>
          <Cifra valoare={lei(d.cashTotal)} />
          <p className="mt-2 text-sm text-[var(--text-2)]">
            {d.cash.some((x) => x != null)
              ? [0, 1].map((i) => `${LOCATII[i + 1]} ${d.cash[i] == null ? '—' : scurtRon(d.cash[i]!)}`).join(' · ')
              : 'pe locații, nu încă raportat'}
          </p>
        </Caseta>

        <Caseta titlu="Avansuri" to="/banca/avansuri" banda={CULOARE_STARE.vechi}>
          <Cifra valoare={lei(d.avansuriTotal)} />
          <p className="mt-2 text-sm text-[var(--text-2)]">
            {d.avansuri.some((x) => x != null)
              ? [0, 1].map((i) => `${LOCATII[i + 1]} ${d.avansuri[i] == null ? '—' : scurtRon(d.avansuri[i]!)}`).join(' · ')
              : 'pe locații, nu încă raportat'}
          </p>
        </Caseta>
      </ul>

      {liniaIncompleta && (
        <p className="mt-4 max-w-2xl text-xs text-[var(--text-3)]">
          „Fonduri proprii" e soldul brut al conturilor curente și poate conține bani trași din
          linia ING (Extra'ROL): nu avem nici cifra agentului (<code>credit_line_drawn</code>),
          nici limita și soldul din care s-ar deduce.
        </p>
      )}
      {!liniaIncompleta && d.deConfirmat && (
        <>
          <p className="mt-4 max-w-2xl text-xs text-[var(--text-3)]">
            Soldul ING de confirmat: poate include linia de credit. Banca trimite un singur sold
            („Expected balance"), din care scădem linia netrasă — e o deducție, nu o cifră primită
            separat.
          </p>
          <p className={`mt-2 max-w-2xl text-xs ${trasa.veche ? 'font-medium text-[var(--atentie-text)]' : 'text-[var(--text-3)]'}`}>
            <SumaTrasaText t={trasa} />
          </p>
        </>
      )}
      <p className="mt-2 max-w-2xl text-xs text-[var(--text-3)]">
        Avansurile nu se adună la Cash: sunt bani ieșiți din casă pentru care încă nu există document.
      </p>
    </div>
  )
}

// ---------- nivelul 2: conturi ----------

export function BanciNivel2Conturi() {
  const d = useBani()
  const sync = useSync()
  const recitesc = useRecitesteConturi()
  const finishAuth = useFinishAuth()
  const [params, setParams] = useSearchParams()
  const [pickerDeschis, setPickerDeschis] = useState(false)
  const [manualDeschis, setManualDeschis] = useState(false)

  // Întoarcerea de la bancă aterizează aici, cu `code` și `state` în adresă.
  //
  // Sau fără. O bancă poate întoarce o eroare (consimțământ refuzat, sesiune
  // expirată la ea, autentificare abandonată), ori poate reveni fără cod. Până
  // pe 8 dec 2026 astea erau ignorate în tăcere și omul rămânea fără niciun
  // mesaj — tot ce știa era că „nu merge".
  const code = params.get('code')
  const state = params.get('state')

  // Se citește o singură dată, la montare: adresa se curăță imediat după, iar
  // mesajul trebuie să rămână pe ecran.
  const [intoarcereRea] = useState<string | null>(() => {
    const eroare = params.get('error')
    if (eroare) {
      const detaliu = params.get('error_description') ?? params.get('error_message')
      return detaliu ? `${eroare} — ${detaliu}` : eroare
    }
    if (params.get('state') && !params.get('code')) {
      return 'banca a revenit fără cod de autorizare'
    }
    return null
  })

  const tratat = useRef(false)
  useEffect(() => {
    if (tratat.current) return
    const curata = () => {
      const p = new URLSearchParams(params)
      for (const k of ['code', 'state', 'error', 'error_description', 'error_message']) p.delete(k)
      setParams(p, { replace: true })
    }
    if (code && state) {
      tratat.current = true
      finishAuth.mutate({ code, state }, { onSettled: curata })
      return
    }
    if (params.get('error') || state) {
      tratat.current = true
      curata()
    }
  }, [code, state, finishAuth, params, setParams])

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Cap titlu="Conturi bancare" fir={[{ nume: 'Bănci', to: '/banca' }, { nume: 'Conturi' }]} inapoi="/banca" />
        </div>
        <div className="mt-1 flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => sync.mutate()}
            disabled={sync.isPending}
            className="rounded-md border border-[var(--linie)] px-3 py-2 text-sm font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)] disabled:opacity-50"
          >
            {sync.isPending ? 'Se actualizează…' : 'Actualizează'}
          </button>
          <button
            type="button"
            onClick={() => recitesc.mutate(undefined)}
            disabled={recitesc.isPending}
            title="Când o bancă e conectată dar n-a adus niciun cont"
            className="rounded-md border border-[var(--linie)] px-3 py-2 text-sm font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)] disabled:opacity-50"
          >
            {recitesc.isPending ? 'Se recitesc…' : 'Recitește conturile'}
          </button>
          <button
            type="button"
            onClick={() => setManualDeschis(true)}
            className="rounded-md border border-[var(--linie)] px-3 py-2 text-sm font-medium text-[var(--text-2)] hover:border-[var(--linie-tare)]"
          >
            Cont manual
          </button>
          <button
            type="button"
            onClick={() => setPickerDeschis(true)}
            className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white hover:bg-black/80"
          >
            Leagă o bancă
          </button>
        </div>
      </div>

      {recitesc.data && (
        <p className="mt-4 rounded-md bg-black/[0.03] p-3 text-sm text-[var(--text-2)]">
          {recitesc.data.banci.map((b) => `${b.banca}: ${b.conturi < 0 ? 'eroare' : `${b.conturi} ${b.conturi === 1 ? 'cont' : 'conturi'}`}`).join(' · ')}
          {recitesc.data.banci.some((b) => b.conturi === 0) && (
            <> O bancă fără niciun cont înseamnă că n-a trimis lista: câmpurile primite sunt{' '}
              {recitesc.data.banci.filter((b) => b.conturi === 0).map((b) => b.chei.join(', ')).join(' | ')}.</>
          )}
        </p>
      )}
      {recitesc.isError && (
        <p className="mt-4 rounded-md bg-[var(--grav-fundal)] p-3 text-sm text-[var(--grav-text)]">
          {(recitesc.error as Error).message}
        </p>
      )}

      {intoarcereRea && (
        <p className="mt-4 rounded-md bg-[var(--grav-fundal)] p-3 text-sm text-[var(--grav-text)]">
          Conectarea nu s-a făcut: {intoarcereRea}. Nimic nu s-a salvat — poți încerca din nou.
        </p>
      )}
      {finishAuth.isPending && (
        <p className="mt-4 rounded-md bg-black/[0.03] p-3 text-sm text-[var(--text-2)]">Se finalizează conectarea…</p>
      )}
      {finishAuth.isError && (
        <p className="mt-4 rounded-md bg-[var(--grav-fundal)] p-3 text-sm text-[var(--grav-text)]">
          {String((finishAuth.error as Error).message)}
        </p>
      )}
      {finishAuth.isSuccess && (
        <p className="mt-4 rounded-md bg-[var(--bun-fundal)] p-3 text-sm text-[var(--bun-text)]">
          {finishAuth.data.bank} conectată — {finishAuth.data.accounts}{' '}
          {finishAuth.data.accounts === 1 ? 'cont' : 'conturi'}.
        </p>
      )}

      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {[...BANCI, ...altiCreditori(d)].map((nume) => {
          const b = despreBanca(nume, d)
          const pericol = b.credite.some((c) => rataEInPericol(c, d.fonduriProprii))
          return (
            <Caseta
              key={nume}
              titlu={nume}
              to={`/banca/conturi/${nume.toLowerCase()}`}
              banda={pericol ? 'var(--grav)' : CULOARE_STARE[b.stare]}
              subsol={
                b.stare === 'nelegat'
                  ? 'Fără extras. Cifrele de credit sunt scrise de mână.'
                  : `Ultimul extras: ${new Date(b.institutie!.last_synced_at!).toLocaleString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`
              }
            >
              <Cifra
                eticheta={b.fonduri.dedus ? 'Bani proprii cont curent' : 'Cont curent'}
                valoare={b.stare === 'nelegat' ? 'nelegat' : leiExact(b.fonduri.proprii)}
                slab={b.stare === 'nelegat'}
              />
              {/* Sumele pe drum la bancă nu sunt o scădere din banii firmei:
                  XPCD-ul le-a luat deja, dar ele n-au plecat încă. Se arată
                  pe rândul lor, ca să se vadă de ce soldul pare mai mic. */}
              {b.fonduri.inAsteptare > 0 && (
                <p className="mt-1 text-xs text-[var(--text-3)]">
                  În așteptare la {b.institutie?.name ?? 'bancă'}:{' '}
                  <span className="cifre">{leiExact(b.fonduri.inAsteptare)}</span> — plăți
                  programate și autorizări de card nedecontate, scăzute deja din soldul băncii.
                </p>
              )}
              {b.credite.length > 0 && (
                <div className="mt-3 border-t border-[var(--linie)] pt-2">
                  {b.linie && b.linie.limit_amount != null ? (
                    b.folosit != null ? (
                      <>
                        <Rand
                          e="Linie de credit folosită"
                          v={`${leiExact(b.folosit)} din ${leiExact(b.linie.limit_amount)}`}
                        />
                        <Rand e="Disponibil pe linie" v={leiExact(b.disponibilLinie)} />
                      </>
                    ) : (
                      <>
                        <Rand e="Linie de credit folosită" v="necunoscut" slab />
                        <Rand e="Disponibil pe linie" v="—" slab />
                      </>
                    )
                  ) : null}
                  {b.credite
                    .filter((c) => c.kind !== 'linie_credit' || c.limit_amount == null)
                    .map((c) => (
                      <CreditScurt key={c.id} c={c} folosit={c.id === b.linie?.id ? b.folosit : undefined} />
                    ))}
                </div>
              )}
            </Caseta>
          )
        })}
      </ul>

      {pickerDeschis && <BankPickerDialog onClose={() => setPickerDeschis(false)} />}
      {manualDeschis && <ContManualDialog onClose={() => setManualDeschis(false)} />}
    </div>
  )
}

// `cuNume` e fals acolo unde titlul casetei spune deja despre ce credit e
// vorba; altfel numele apare de două ori, unul sub altul.
// Creditori care nu sunt bănci cu conturi: leasing, de pildă. N-au cont curent
// de citit, dar au rată — și rata e cifra care contează lunar.
function altiCreditori(d: ReturnType<typeof useBani>): string[] {
  const aleBancilor = new Set(BANCI.map((b) => b.toUpperCase()))
  return [...new Set((d.credite.data ?? [])
    .map((c) => c.bank)
    .filter((b) => !aleBancilor.has(b.toUpperCase())))]
}

// `folosit`: suma trasă, când vine din altă parte decât din cifra scrisă de om
// (la linia ING, din metricul agentului ori dedusă din sold).
function CreditScurt(
  { c, cuNume = true, folosit }: { c: Credit; cuNume?: boolean; folosit?: number | null },
) {
  if (c.kind === 'linie_credit') {
    const trasa = folosit ?? c.balance
    return (
      <>
        {cuNume && <Rand e={c.label ?? NUME_FEL[c.kind]} v="" />}
        <Rand e="Limită" v={c.limit_amount == null ? 'nesetată' : leiExact(c.limit_amount)} slab={c.limit_amount == null} />
        <Rand e="Folosit" v={trasa == null ? 'nesetat' : leiExact(trasa)} slab={trasa == null} />
      </>
    )
  }
  return (
    <>
      <Rand e={`${NUME_FEL[c.kind]}, sold`} v={leiExact(c.balance)} />
      <Rand e="La data de" v={dataRo(c.balance_date)} />
      <Rand e="Rată lunară" v={c.monthly_payment == null ? 'nesetată' : leiExact(c.monthly_payment)} slab={c.monthly_payment == null} />
      <Rand e="Scadența" v={c.due_day == null ? 'nesetată' : `ziua ${c.due_day}`} slab={c.due_day == null} />
    </>
  )
}

// ---------- nivelul 2: cash și avansuri ----------

export function BanciNivel2Registre({ registru }: { registru: 'casa' | 'avansuri' }) {
  const d = useBani()
  const eCash = registru === 'casa'
  const valori = eCash ? d.cash : d.avansuri
  const titlu = eCash ? 'Cash' : 'Avansuri'

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <Cap titlu={titlu} fir={[{ nume: 'Bănci', to: '/banca' }, { nume: titlu }]} inapoi="/banca" />

      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {[1, 2].map((l, i) => (
          <Caseta
            key={l}
            titlu={`${titlu} ${LOCATII[l]}`}
            to={`/registru/${registru}?locatie=${l}`}
            banda={CULOARE_STARE[eCash ? 'proaspat' : 'vechi']}
            subsol="Click pentru registrul complet"
          >
            <Cifra valoare={lei(valori[i])} slab={valori[i] == null} />
          </Caseta>
        ))}
      </ul>
    </div>
  )
}

// ---------- nivelul 3: extrasul unei bănci ----------

const PERIOADE = [
  { cheie: 30, nume: '30 de zile' },
  { cheie: 90, nume: '90 de zile' },
  { cheie: 365, nume: 'Un an' },
]

export function BanciNivel3() {
  const { banca } = useParams<{ banca: string }>()
  const [zile, setZile] = useState(30)
  const d = useBani()

  const nume = BANCI.find((b) => b.toLowerCase() === (banca ?? '').toLowerCase())
  // Toate hook-urile se cheamă necondiționat; banca necunoscută se tratează
  // după, altfel ordinea hook-urilor s-ar schimba între randări.
  const b = despreBanca(nume ?? '—', d)
  const idConturi = b.conturi.map((c) => c.id)
  const tranzactii = useTranzactiiCont(idConturi, zile)
  const flux = useFluxZilnic(30, idConturi)

  if (!nume) return <Navigate to="/banca/conturi" replace />

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <Cap
        titlu={nume}
        fir={[{ nume: 'Bănci', to: '/banca' }, { nume: 'Conturi', to: '/banca/conturi' }, { nume }]}
        inapoi="/banca/conturi"
      />

      {/* Conturile băncii */}
      <ul className="mt-5 space-y-2">
        {b.conturi.map((c) => (
          <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-3 rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5">
            <span>
              <span className="block text-sm font-medium">{c.name}</span>
              {c.iban && <span className="cifre mt-0.5 block text-xs text-[var(--text-3)]">{c.iban}</span>}
            </span>
            <span className="cifre text-sm font-semibold">{leiExact(c.current_balance)}</span>
          </li>
        ))}
        {b.credite.map((c) => (
          <li key={c.id} className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5">
            <p className="text-sm font-medium">{c.label ?? NUME_FEL[c.kind]}</p>
            <div className="mt-1">
              <CreditScurt c={c} cuNume={false} folosit={c.id === b.linie?.id ? b.folosit : undefined} />
            </div>
            {c.note && <p className="mt-2 text-xs text-[var(--text-3)]">{c.note}</p>}
          </li>
        ))}
      </ul>

      {b.stare === 'nelegat' && (
        <p className="mt-5 rounded-[14px] border border-dashed border-[var(--linie-tare)] px-4 py-5 text-sm text-[var(--text-2)]">
          {nume} nu e legată, deci nu există extras de citit. Cifrele de credit de mai sus sunt
          scrise de mână și poartă data lor.
        </p>
      )}

      {idConturi.length > 0 && (
        <>
          {flux.data && flux.data.some((z) => z.intrari || z.iesiri) && (
            <section className="mt-6"><FluxBani zile={flux.data} /></section>
          )}

          <section className="mt-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                Extras
              </h2>
              <select
                value={zile}
                onChange={(e) => setZile(Number(e.target.value))}
                className="rounded-md border border-[var(--linie-tare)] px-3 py-1.5 text-sm"
              >
                {PERIOADE.map((p) => <option key={p.cheie} value={p.cheie}>{p.nume}</option>)}
              </select>
            </div>

            {tranzactii.isLoading && <p className="mt-3 text-sm text-[var(--text-2)]">Se încarcă…</p>}
            {!tranzactii.isLoading && (tranzactii.data ?? []).length === 0 && (
              <p className="mt-3 text-sm text-[var(--text-2)]">Nicio tranzacție în perioada aleasă.</p>
            )}

            {(tranzactii.data ?? []).length > 0 && (
              <div className="mt-3 overflow-x-auto rounded-[14px] border border-[var(--linie)] bg-[var(--card)]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--linie)] text-left text-[13px] text-[var(--text-2)]">
                      <th className="whitespace-nowrap px-3 py-2.5 font-medium">Când</th>
                      <th className="px-3 py-2.5 font-medium">Ce</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">Sumă</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(tranzactii.data ?? []).map((t) => (
                      <tr key={t.id} className="border-b border-[var(--linie)] align-top last:border-0">
                        <td className="cifre whitespace-nowrap px-3 py-2.5 text-[var(--text-2)]">
                          {t.booking_date.slice(8, 10)}.{t.booking_date.slice(5, 7)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="block">{t.counterparty ?? t.description ?? 'Fără detalii'}</span>
                          <span className="mt-0.5 block text-xs text-[var(--text-3)]">
                            {t.bank_code ?? '—'}
                            {t.is_internal && ' · transfer între conturile firmei'}
                            {t.counterparty && t.counterparty_source === 'parsed' && ' · nume citit din descriere'}
                          </span>
                        </td>
                        <td className={`cifre whitespace-nowrap px-3 py-2.5 text-right font-semibold ${
                          t.direction === 'in' ? 'text-[var(--bun-text)]' : ''
                        }`}>
                          {t.direction === 'in' ? '+' : '−'}{nr2.format(Math.abs(t.amount))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
