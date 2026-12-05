-- =====================================================================
-- Conturile bancare ale firmei, prin Enable Banking (PSD2, doar citire)
--
-- Schema e preluată din aplicația personală de avere netă a lui Andrei
-- (`net worth`), unde rulează în producție din iulie 2026. Tabelele sunt
-- prefixate cu `bank_` pentru că aici trăiesc lângă tabelele restaurantului,
-- iar nume ca `accounts` sau `transactions` sunt prea generice ca să fie
-- lăsate libere într-o bază comună.
--
-- Ce s-a schimbat față de original, și de ce:
--   1. `psu_type` nu mai e fixat pe "personal" în cod — conturile de firmă cer
--      "business". Valoarea se ține pe instituție, ca să se poată alege per bancă.
--   2. `state`-ul de autorizare nu mai stă într-o singură cheie globală
--      (`app_settings.eb_auth_state`): acolo două conectări pornite în paralel
--      se calcă una pe alta. Aici fiecare pornire are rândul ei, cu termen.
--   3. Accesul e restrâns la rolul `owner` prin RLS. Marketingul (Bianca) și
--      restul rolurilor nu văd nimic din tabelele astea.
--
-- De ce NU există coloană `company_id`: e o singură firmă, Drunken Rat SRL, cu
-- doi administratori care văd amândoi tot. O coloană de firmă n-ar separa nimic
-- și ar trebui filtrată peste tot degeaba. Separarea care contează — ca restul
-- angajaților să nu vadă banii — o face RLS pe rol. Dacă apare vreodată o a doua
-- firmă, atunci se adaugă, nu acum.
-- =====================================================================

-- ---------- Instituții (băncile conectate) ----------
create table bank_institutions (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  eb_session_id       text,
  psu_type            text not null default 'business'
                        check (psu_type in ('business', 'personal')),
  status              text not null default 'active'
                        check (status in ('active', 'consent_expired', 'error')),
  consent_expires_at  timestamptz,
  last_synced_at      timestamptz,
  connected_by        uuid references staff_profiles(id) on delete set null,
  created_at          timestamptz not null default now()
);

comment on column bank_institutions.consent_expires_at is
  'access.valid_until din sesiunea Enable Banking. Consimțământul PSD2 expiră și trebuie reînnoit de om, pe site-ul băncii; fără reînnoire, sincronizarea se oprește.';
comment on column bank_institutions.psu_type is
  'Tipul de client declarat la autorizare. Conturile firmei cer business; se ține pe instituție pentru că nu toate băncile suportă același lucru.';

-- ---------- Conturi ----------
create table bank_accounts (
  id               uuid primary key default gen_random_uuid(),
  institution_id   uuid not null references bank_institutions(id) on delete cascade,
  eb_account_uid   text unique,
  iban             text,
  name             text not null,
  currency         text not null default 'RON',
  account_type     text not null default 'checking'
                     check (account_type in ('checking', 'savings', 'credit_line', 'cash')),
  current_balance  numeric(14,2),
  include_in_total boolean not null default true,
  updated_at       timestamptz not null default now(),
  created_at       timestamptz not null default now()
);

-- IBAN-ul e identitatea STABILĂ a contului. `eb_account_uid` se schimbă la fiecare
-- reautorizare: pe 7 oct 2026, în aplicația personală, un upsert pe uid a creat
-- 5 conturi duplicate și a dublat soldurile. Vezi `findExisting` în funcție.
create unique index bank_accounts_institution_iban_key
  on bank_accounts (institution_id, iban)
  where iban is not null;

comment on column bank_accounts.include_in_total is
  'Linia de credit ING (Extra''ROL) se trage și se rambursează zilnic. Scoasă din total, ca rambursările să nu arate ca mișcări de cash.';

-- ---------- Istoric solduri ----------
create table bank_balances_history (
  id          bigint generated always as identity primary key,
  account_id  uuid not null references bank_accounts(id) on delete cascade,
  balance     numeric(14,2) not null,
  recorded_at timestamptz not null default now()
);

create index bank_balances_history_account_time
  on bank_balances_history (account_id, recorded_at desc);

-- ---------- Categorii ----------
create table bank_categories (
  id    uuid primary key default gen_random_uuid(),
  name  text not null unique,
  kind  text not null default 'expense' check (kind in ('income', 'expense')),
  icon  text
);

-- ---------- Tranzacții ----------
create table bank_transactions (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references bank_accounts(id) on delete cascade,
  external_id   text not null unique,
  amount        numeric(14,2) not null,
  currency      text not null default 'RON',
  direction     text not null check (direction in ('in', 'out')),
  description   text,
  counterparty  text,
  booking_date  date not null,
  category_id   uuid references bank_categories(id) on delete set null,
  created_at    timestamptz not null default now()
);

comment on column bank_transactions.external_id is
  'Cheia de deduplicare: id-ul NOSTRU de cont plus referința băncii — "{account_id}|{ref}". Nu uid-ul Enable Banking: acela se schimbă la reautorizare și a reimportat 25 de tranzacții ca dubluri pe 7 oct 2026.';

create index bank_transactions_date     on bank_transactions (booking_date desc);
create index bank_transactions_account  on bank_transactions (account_id, booking_date desc);
create index bank_transactions_category on bank_transactions (category_id);

-- ---------- Reguli de categorisire ----------
create table bank_category_rules (
  id          uuid primary key default gen_random_uuid(),
  pattern     text not null,
  category_id uuid not null references bank_categories(id) on delete cascade,
  direction   text check (direction in ('in', 'out')),
  amount      numeric(14,2),
  priority    int not null default 100,
  created_at  timestamptz not null default now()
);

comment on column bank_category_rules.direction is
  'Fără sens, o regulă de cheltuială prinde și încasarea de la aceeași contrapartidă.';

-- ---------- Starea autorizării ----------
-- Un rând pe fiecare pornire de conectare. În aplicația personală era o singură
-- cheie globală, ceea ce rupe orice conectare pornită în paralel.
create table bank_auth_states (
  state        text primary key,
  started_by   uuid references staff_profiles(id) on delete set null,
  aspsp_name   text,
  redirect_url text not null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default (now() + interval '30 minutes')
);

-- =====================================================================
-- Acces: numai administratorii. Scrierea reală o face funcția de pe server,
-- cu cheia de serviciu; din aplicație se citește și se editează doar
-- categoriile, regulile și numele conturilor.
-- =====================================================================
alter table bank_institutions    enable row level security;
alter table bank_accounts        enable row level security;
alter table bank_balances_history enable row level security;
alter table bank_categories      enable row level security;
alter table bank_transactions    enable row level security;
alter table bank_category_rules  enable row level security;
alter table bank_auth_states     enable row level security;

create policy bank_institutions_owner on bank_institutions
  for select using (current_staff_role() = 'owner');
create policy bank_accounts_owner on bank_accounts
  for select using (current_staff_role() = 'owner');
create policy bank_accounts_rename on bank_accounts
  for update using (current_staff_role() = 'owner')
  with check (current_staff_role() = 'owner');
create policy bank_balances_history_owner on bank_balances_history
  for select using (current_staff_role() = 'owner');
create policy bank_transactions_owner on bank_transactions
  for select using (current_staff_role() = 'owner');
create policy bank_transactions_categorise on bank_transactions
  for update using (current_staff_role() = 'owner')
  with check (current_staff_role() = 'owner');
create policy bank_categories_owner on bank_categories
  for all using (current_staff_role() = 'owner')
  with check (current_staff_role() = 'owner');
create policy bank_category_rules_owner on bank_category_rules
  for all using (current_staff_role() = 'owner')
  with check (current_staff_role() = 'owner');

-- `bank_auth_states` nu se citește niciodată din aplicație: e strict între
-- funcția care pornește autorizarea și cea care primește întoarcerea de la bancă.
-- Fără nicio politică, RLS respinge orice cerere venită cu cheia publică.

-- Fără GRANT, Postgres respinge cererea înainte să ajungă la RLS.
grant select on bank_institutions, bank_accounts, bank_balances_history,
  bank_transactions, bank_categories, bank_category_rules to authenticated;
grant insert, update, delete on bank_categories, bank_category_rules to authenticated;
grant update on bank_accounts, bank_transactions to authenticated;

-- =====================================================================
-- Categorii de pornire — ale unei firme, nu ale unei familii.
-- =====================================================================
insert into bank_categories (name, kind, icon) values
  ('Furnizori marfă',        'expense', '📦'),
  ('Furnizori servicii',     'expense', '🧾'),
  ('Salarii',                'expense', '👥'),
  ('Taxe și contribuții',    'expense', '🏛️'),
  ('Chirii',                 'expense', '🔑'),
  ('Utilități',              'expense', '💡'),
  ('Comisioane livrare',     'expense', '🛵'),
  ('Comisioane bancare',     'expense', '🏦'),
  ('Rate credite',           'expense', '📉'),
  ('Linie de credit',        'expense', '🔄'),
  ('Transferuri între conturi', 'expense', '↔️'),
  ('Avansuri trezorerie',    'expense', '💼'),
  ('Alte cheltuieli',        'expense', '❓'),
  ('Încasări card',          'income',  '💳'),
  ('Încasări numerar',       'income',  '💵'),
  ('Încasări livrare',       'income',  '🛵'),
  ('Alte venituri',          'income',  '➕');
