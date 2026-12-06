-- Creditele firmei.
--
-- Nu vin din extrase: băncile nu le expun prin PSD2, iar trei din patru bănci
-- nici măcar nu sunt legate. Le scriu administratorii, din balanță, și fiecare
-- sold poartă data lui — un sold de credit fără dată e o cifră care pare de azi
-- și e de acum două luni.

create table if not exists cfo_credits (
  id              uuid primary key default gen_random_uuid(),
  bank            text not null,
  kind            text not null check (kind in ('credit_termen_lung', 'linie_credit', 'leasing')),
  label           text,
  -- contul liniei de credit din extras, când îl știm: prin el se poate citi
  -- automat cât e tras, fără completare manuală
  account_ref     text,
  limit_amount    numeric,
  balance         numeric,
  balance_date    date,
  monthly_payment numeric,
  due_day         smallint check (due_day between 1 and 31),
  interest        text,
  -- avem extras pentru el? cât timp nu, cifra rămâne cea scrisă de om
  linked          boolean not null default false,
  note            text,
  set_by          text,
  updated_at      timestamptz not null default now()
);

alter table cfo_credits enable row level security;
drop policy if exists cfo_credits_owner on cfo_credits;
create policy cfo_credits_owner on cfo_credits
  for all using (current_staff_role() = 'owner')
  with check (current_staff_role() = 'owner');

comment on column cfo_credits.balance_date is
  'Data soldului. Se afișează lângă cifră: altfel pare de azi.';
comment on column cfo_credits.account_ref is
  'Contul din extras prin care se vede linia de credit, dacă îl știm.';

-- Soldurile din balanța de la 31.10.2026, puse de Andrei, de confirmat cu
-- contabilul. Rata lunară, scadența și dobânda rămân de completat.
insert into cfo_credits (bank, kind, label, balance, balance_date, note, set_by)
select * from (values
  ('BT',        'credit_termen_lung', 'BT · credit',        319661.02, date '2026-10-31',
   'Din balanța la 31.10.2026. De confirmat cu contabilul.', 'andrei'),
  ('ProCredit', 'credit_termen_lung', 'ProCredit · credit', 315985.81, date '2026-10-31',
   'Din balanța la 31.10.2026. De confirmat cu contabilul.', 'andrei'),
  ('BRD',       'credit_termen_lung', 'BRD · credit',        22222.08, date '2026-10-31',
   'Din balanța la 31.10.2026. De confirmat cu contabilul.', 'andrei')
) as v(bank, kind, label, balance, balance_date, note, set_by)
where not exists (select 1 from cfo_credits);

-- Linia ING. Tragerile și rambursările apar în extras pe contul 999919527325.
-- Dacă importăm și extrasul acelui cont, soldul folosit se citește direct și nu
-- mai trebuie scris de nimeni.
insert into cfo_credits (bank, kind, label, account_ref, linked, note, set_by)
select 'ING', 'linie_credit', 'ING linie de credit (Extra''ROL)', '999919527325', false,
       'Nelegat. Tragerile și rambursările se văd în extrasul ING pe contul 999919527325; după importul lui, soldul folosit se citește automat.',
       'andrei'
where not exists (select 1 from cfo_credits where bank = 'ING' and kind = 'linie_credit');
