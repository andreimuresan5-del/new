-- Registrul de casă și cel de avansuri.
--
-- Până acum banii din casă existau doar ca o cifră pe zi în `cfo_metrics`:
-- „numerar în casă, 7.300 lei". Cifra aia nu răspunde la întrebarea care
-- contează — de unde au venit și pe ce s-au dus. De-aceea mișcările se țin
-- rând cu rând, cu document sau fără, cu cine le-a postat.
--
-- Avansurile stau în registru separat și NU intră în banii disponibili: sunt
-- bani dați din casă care încă n-au o chitanță în spate. Puși la un loc cu
-- numerarul, ar arăta mai mulți bani decât sunt.

create table if not exists cfo_treasury_entries (
  -- cheia vine de la agent și e stabilă: retrimiterea corectează rândul
  entry_key     text primary key,
  day           date not null,
  -- ora lipsește des (o postare pe WhatsApp fără oră); nu o inventăm
  "time"        time,
  location_id   smallint not null check (location_id in (1, 2)),
  register      text not null check (register in ('casa', 'avansuri')),
  type          text not null check (type in (
                  'incasare_vanzari', 'incasare_avans', 'plata_cu_document',
                  'plata_neverificata', 'depunere_banca', 'corectie')),
  -- semnul spune direcția: + intrare, − ieșire
  amount        numeric not null,
  description   text,
  has_document  boolean not null default false,
  evidence_url  text,
  source        text not null check (source in ('symbai', 'whatsapp')),
  posted_by     text,
  status        text not null default 'verificat' check (status in ('verificat', 'de_lamurit')),
  note          text,
  run_id        uuid references cfo_runs(id) on delete set null,
  updated_at    timestamptz not null default now()
);

create index if not exists cfo_treasury_registru
  on cfo_treasury_entries (register, location_id, day, "time");

alter table cfo_treasury_entries enable row level security;
drop policy if exists cfo_treasury_entries_owner on cfo_treasury_entries;
create policy cfo_treasury_entries_owner on cfo_treasury_entries
  for select using (current_staff_role() = 'owner');

-- Soldul de pornire al fiecărui registru. Fără el, aplicația poate arăta
-- mișcările, dar nu soldul după fiecare mișcare — și atunci scrie asta, în loc
-- să pornească de la zero și să mintă.
create table if not exists cfo_opening_balances (
  register    text not null check (register in ('casa', 'avansuri')),
  location_id smallint not null check (location_id in (1, 2)),
  day         date not null,
  amount      numeric not null,
  set_by      text,
  updated_at  timestamptz not null default now(),
  primary key (register, location_id)
);

alter table cfo_opening_balances enable row level security;
drop policy if exists cfo_opening_balances_owner on cfo_opening_balances;
create policy cfo_opening_balances_owner on cfo_opening_balances
  for all using (current_staff_role() = 'owner')
  with check (current_staff_role() = 'owner');

comment on table cfo_treasury_entries is
  'Mișcările de numerar și de avansuri, rând cu rând, trimise de agent.';
comment on column cfo_treasury_entries.amount is
  'Pozitiv = intrare, negativ = ieșire. Semnul e singurul care spune direcția.';
comment on table cfo_opening_balances is
  'Soldul de la care pornește fiecare registru. Îl scriu administratorii.';
