-- Butoanele Da/Nu de la „De decis" nu salvau nimic.
--
-- Cauza nu era lipsa indexului unic, ci faptul că era PARȚIAL. Migrarea
-- 20261205000006 l-a creat așa:
--
--   create unique index cfo_decisions_intrebare_unica
--     on cfo_decisions (report_id, question_id)
--     where question_id is not null;
--
-- Postgres nu poate deduce un index parțial dintr-un `on conflict (a, b)` decât
-- dacă instrucțiunea poartă ea însăși predicatul indexului (`... where
-- question_id is not null`). PostgREST — deci `supabase.upsert(...,
-- { onConflict: 'report_id,question_id' })` — nu trimite niciun predicat, așa
-- că fiecare apăsare pe Da sau Nu se întorcea cu:
--
--   42P10: there is no unique or exclusion constraint matching the
--          ON CONFLICT specification
--
-- Eroarea era aruncată de mutație și nu o prindea nimeni: butonul rămânea ca
-- înainte, fără niciun semn. Verificat pe 19 dec 2026, direct pe bază: inserția
-- cu `on conflict (report_id, question_id)` cade cu 42P10, iar `cfo_decisions`
-- n-are nici astăzi vreun răspuns la o întrebare din raport.
--
-- Reparația e indexul fără predicat. Nu schimbă nimic din ce apăra cel vechi:
-- într-un index unic, două NULL-uri nu sunt egale (fără `nulls not distinct`),
-- deci rândurile de registru — deciziile pe recomandări și pe alerte, care au
-- `report_id` și `question_id` goale — rămân la fel de libere ca până acum.

drop index if exists cfo_decisions_intrebare_unica;

create unique index if not exists cfo_decisions_intrebare_unica
  on cfo_decisions (report_id, question_id);

comment on index cfo_decisions_intrebare_unica is
  'Un singur răspuns pe întrebare. NEPARȚIAL, intenționat: `on conflict (report_id, question_id)` nu poate deduce un index parțial, iar upsert-ul din aplicație cădea cu 42P10.';
