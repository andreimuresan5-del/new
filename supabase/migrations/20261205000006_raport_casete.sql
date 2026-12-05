-- Raportul agentului: de la un bloc de text la casete și întrebări cu răspuns.
--
-- Până acum raportul era un titlu plus `body_md`, iar cifrele stăteau în `kpis`
-- ca dicționar. Un administrator care deschide telefonul dimineața nu citește
-- un raport: se uită la patru-cinci casete și răspunde la o întrebare. De-aia
-- casetele și întrebările vin acum structurate de la agent, nu scrise în text.
--
-- Ambele coloane au implicit `[]`, deci rapoartele scrise în formatul vechi
-- rămân valide și se afișează ca înainte.

alter table cfo_reports
  add column if not exists cards jsonb not null default '[]'::jsonb,
  add column if not exists decisions jsonb not null default '[]'::jsonb;

-- Întrebările din raport nu au în spate o recomandare sau o alertă — sunt ale
-- raportului. `cfo_decisions` trebuie deci să poată ține și răspunsul la o
-- întrebare liberă, nu doar decizia pe o recomandare.
alter table cfo_decisions
  add column if not exists report_id uuid references cfo_reports(id) on delete cascade,
  add column if not exists question_id text,
  add column if not exists question text,
  add column if not exists impact_ron numeric;

-- Un singur răspuns pe întrebare: dacă Andrei apasă „Nu" după ce a apăsat
-- „Da", se schimbă răspunsul, nu se adaugă a doua decizie. Fără asta,
-- `recent_decisions` i-ar servi agentului două adevăruri contradictorii.
create unique index if not exists cfo_decisions_intrebare_unica
  on cfo_decisions (report_id, question_id)
  where question_id is not null;

comment on column cfo_reports.cards is
  'Casetele raportului, în ordinea afișării. Schema e validată la /api/agent/report.';
comment on column cfo_reports.decisions is
  'Întrebările cu răspuns da/nu din raport. Răspunsul ajunge în cfo_decisions.';
comment on column cfo_decisions.question_id is
  'id-ul întrebării din cfo_reports.decisions; agentul leagă răspunsul de el.';
