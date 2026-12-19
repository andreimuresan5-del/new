// Tot ce așteaptă un răspuns, într-un singur loc, plus ce s-a răspuns deja.
//
// Până acum alertele erau într-o pagină și recomandările în alta, iar
// întrebările din raport într-a treia. Dimineața nu te interesează din ce
// tabel vine un lucru, ci dacă îți cere ceva.

import { useState } from 'react'
import {
  useAlerts, useDecideRecommendation, useDecizii, useLatestDaily,
  useRecommendations, useRaspunsuri, useRaspundeLaIntrebare, useSetAlertStatus,
  LOCATII, type Severity,
} from './api'
import { scurtRon } from './Casete'
import { Bec, Gol, ziua } from './ui'
import { mesajEroare, textRaspuns } from './raspunsuri'

function Buton({
  text, onClick, ales, pending, ton = 'normal',
}: {
  text: string; onClick: () => void; ales?: boolean; pending?: boolean
  ton?: 'normal' | 'tare'
}) {
  return (
    <button
      type="button"
      disabled={pending}
      onClick={onClick}
      className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-50 ${
        ales
          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
          : ton === 'tare'
            ? 'border-[var(--linie-tare)] bg-black/[0.03] text-[var(--text)] hover:border-[var(--text-3)]'
            : 'border-[var(--linie)] bg-black/[0.03] text-[var(--text)] hover:border-[var(--linie-tare)]'
      }`}
    >
      {text}
    </button>
  )
}

function Cadru({
  nivel, titlu, detaliu, suma, locatie, copii, eroare,
}: {
  nivel: Severity; titlu: string; detaliu?: string | null
  suma?: string | null; locatie?: number | null; copii: React.ReactNode
  // Ce n-a mers la ultima apăsare. Scris sub butoane, nu înghițit.
  eroare?: string | null
}) {
  return (
    <li className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3.5">
      <div className="flex items-start gap-3">
        <Bec nivel={nivel} className="mt-1.5" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{titlu}</p>
          {detaliu && <p className="mt-0.5 text-sm text-[var(--text-2)]">{detaliu}</p>}
          <p className="mt-1 text-xs text-[var(--text-3)]">
            {[locatie != null ? LOCATII[locatie] : null, suma].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2 pl-[22px]">{copii}</div>
      {eroare && (
        <p className="mt-2 pl-[22px] text-xs font-semibold" style={{ color: 'var(--grav-text)' }}>
          {eroare}
        </p>
      )}
    </li>
  )
}

export function DeciziiPage() {
  const [vadIstoric, setVadIstoric] = useState(false)
  const alerte = useAlerts(true)
  const recomandari = useRecommendations()
  const raport = useLatestDaily()
  const raspunsuri = useRaspunsuri(raport.data?.id)
  const istoric = useDecizii()

  const setStareAlerta = useSetAlertStatus()
  const decideRec = useDecideRecommendation()
  const raspunde = useRaspundeLaIntrebare()

  const deschise = alerte.data ?? []
  const propuse = (recomandari.data ?? []).filter((r) => r.status === 'proposed')
  const intrebari = raport.data?.decisions ?? []

  const seIncarca = alerte.isLoading || recomandari.isLoading || raport.isLoading
  const nimic = !seIncarca && deschise.length === 0 && propuse.length === 0 && intrebari.length === 0

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-16">
      <h1 className="text-xl font-semibold tracking-tight">Decizii</h1>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">
        Tot ce așteaptă un răspuns de la voi: alerte, recomandări, întrebările din raport.
      </p>

      {seIncarca && <p className="mt-6 text-sm text-[var(--text-2)]">Se încarcă…</p>}
      {nimic && <Gol text="Nimic de decis. Nicio alertă deschisă, nicio recomandare, nicio întrebare." />}

      {/* Întrebările din raportul de azi */}
      {intrebari.length > 0 && raport.data && (
        <section className="mt-6">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
            Întrebările din raport
          </h2>
          <ul className="mt-2.5 space-y-2">
            {intrebari.map((i) => {
              const dat = (raspunsuri.data ?? []).find((r) => r.question_id === i.id)
              return (
                <Cadru
                  key={i.id}
                  nivel="yellow"
                  titlu={i.question}
                  suma={i.impact_ron ? `${scurtRon(i.impact_ron)} lei` : null}
                  detaliu={dat ? textRaspuns(dat) : null}
                  eroare={
                    raspunde.isError && raspunde.variables?.intrebare.id === i.id
                      ? mesajEroare(raspunde.error)
                      : raspunde.isPending && raspunde.variables?.intrebare.id === i.id
                        ? 'se salvează…'
                        : null
                  }
                  copii={
                    <>
                      <Buton
                        text="Da" ales={dat?.decision === 'approved'} pending={raspunde.isPending}
                        onClick={() => raspunde.mutate({ reportId: raport.data!.id, intrebare: i, raspuns: 'approved' })}
                      />
                      <Buton
                        text="Nu" ales={dat?.decision === 'rejected'} pending={raspunde.isPending}
                        onClick={() => raspunde.mutate({ reportId: raport.data!.id, intrebare: i, raspuns: 'rejected' })}
                      />
                    </>
                  }
                />
              )
            })}
          </ul>
        </section>
      )}

      {/* Recomandări */}
      {propuse.length > 0 && (
        <section className="mt-7">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
            Recomandări
          </h2>
          <ul className="mt-2.5 space-y-2">
            {propuse.map((r) => (
              <Cadru
                key={r.id}
                nivel="yellow"
                titlu={r.decision_needed || r.title}
                detaliu={r.rationale}
                locatie={r.location_id}
                suma={r.impact_ron_month ? `${scurtRon(r.impact_ron_month)} lei/lună` : null}
                copii={
                  <>
                    <Buton text="Aprob" pending={decideRec.isPending}
                      onClick={() => decideRec.mutate({ id: r.id, status: 'approved' })} />
                    <Buton text="Resping" pending={decideRec.isPending}
                      onClick={() => decideRec.mutate({ id: r.id, status: 'rejected' })} />
                    <Buton text="Amân" ton="tare" pending={decideRec.isPending}
                      onClick={() => decideRec.mutate({ id: r.id, status: 'proposed', note: 'amânat' })} />
                  </>
                }
              />
            ))}
          </ul>
        </section>
      )}

      {/* Alerte */}
      {deschise.length > 0 && (
        <section className="mt-7">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
            Alerte deschise
          </h2>
          <ul className="mt-2.5 space-y-2">
            {deschise.map((a) => (
              <Cadru
                key={a.id}
                nivel={a.severity}
                titlu={a.title}
                detaliu={a.message}
                locatie={a.location_id}
                suma={a.amount_ron ? `${scurtRon(a.amount_ron)} lei` : null}
                copii={
                  <>
                    <Buton text="Rezolvat" pending={setStareAlerta.isPending}
                      onClick={() => setStareAlerta.mutate({ id: a.id, status: 'resolved' })} />
                    <Buton text="Resping" pending={setStareAlerta.isPending}
                      onClick={() => setStareAlerta.mutate({ id: a.id, status: 'dismissed' })} />
                    {a.status === 'new' && (
                      <Buton text="Am văzut" ton="tare" pending={setStareAlerta.isPending}
                        onClick={() => setStareAlerta.mutate({ id: a.id, status: 'seen' })} />
                    )}
                  </>
                }
              />
            ))}
          </ul>
        </section>
      )}

      {/* Istoricul */}
      <section className="mt-8">
        <button
          type="button"
          onClick={() => setVadIstoric((v) => !v)}
          className="text-sm font-medium text-[var(--text-2)] underline hover:text-[var(--text)]"
        >
          {vadIstoric ? 'Ascunde ce s-a decis' : 'Ce s-a decis până acum'}
        </button>

        {vadIstoric && (
          <ul className="mt-3 space-y-2">
            {(istoric.data ?? []).length === 0 && (
              <li className="text-sm text-[var(--text-2)]">Nicio decizie înregistrată încă.</li>
            )}
            {(istoric.data ?? []).map((d) => (
              <li key={d.id} className="rounded-[14px] border border-[var(--linie)] bg-[var(--card)] px-4 py-3">
                <p className="text-sm">
                  {d.question ?? d.note ?? 'Decizie'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  {NUME_DECIZIE[d.decision] ?? d.decision} · {d.decided_by} · {ziua(d.created_at)}
                  {d.impact_ron ? ` · ${scurtRon(d.impact_ron)} lei` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

const NUME_DECIZIE: Record<string, string> = {
  approved: 'Da / aprobat',
  rejected: 'Nu / respins',
  postponed: 'Amânat',
  seen: 'Văzut',
  resolved: 'Rezolvat',
  dismissed: 'Respins',
  comment: 'Comentariu',
}
