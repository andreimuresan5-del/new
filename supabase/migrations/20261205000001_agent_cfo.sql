-- =====================================================================
-- Agentul CFO: ce scrie el în tablou și ce decideți voi pe baza lui.
--
-- Schema vine din kit-ul CFO primit de la Andrei pe 5 dec 2026. Două lucruri
-- s-au schimbat față de el, și e bine de știut dacă citești kit-ul în paralel:
--
--   1. Tabelele sunt prefixate `cfo_`. În kit se numeau `alerts`, `reports`,
--      `recommendations`, `metrics_daily`, `targets`, `agent_runs`,
--      `decisions_log`, `agent_context`. Aici trăiesc lângă tabelele
--      restaurantului, unde „alerts" și „reports" ar putea însemna și
--      incidentele HACCP, și rapoartele de marketing. Corespondența:
--        agent_runs → cfo_runs          alerts         → cfo_alerts
--        reports    → cfo_reports       recommendations→ cfo_recommendations
--        metrics_daily → cfo_metrics    targets        → cfo_targets
--        decisions_log → cfo_decisions  agent_context  → cfo_context
--
--   2. Kit-ul avea un tabel `locations` care oglindea locațiile din Symbai, cu
--      id-urile lor (1 Astur, 2 Drunken Rat). Aici există deja un tabel
--      `locations`, al aplicației, cu alte id-uri. Nu îl dublăm și nu oglindim
--      Symbai într-un tabel pe care nu-l actualizează nimeni: `location_id` e un
--      număr mic, exact id-ul din Symbai, fără cheie străină. Symbai rămâne sursa
--      de adevăr pentru locații.
--
--   3. Accesul nu mai trece printr-un tabel `app_users`, ci prin rolul din
--      `staff_profiles`, ca tot restul aplicației.
-- =====================================================================

create type cfo_severity   as enum ('green', 'yellow', 'red');
create type cfo_alert_state as enum ('new', 'seen', 'resolved', 'dismissed');
create type cfo_rec_state  as enum ('proposed', 'approved', 'rejected', 'in_progress', 'done', 'expired');
create type cfo_rec_kind   as enum ('stop_loss', 'protect_cash', 'growth');
create type cfo_report_kind as enum ('daily', 'weekly', 'monthly', 'adhoc');
create type cfo_run_state  as enum ('running', 'ok', 'partial', 'failed');

comment on type cfo_rec_kind is
  'stop_loss = oprește o pierdere; protect_cash = apără lichiditatea; growth = aduce venit.';

-- ---------- Indicatori ----------
create table cfo_metrics (
  day         date not null,
  location_id smallint,                      -- id-ul din Symbai: 1 Astur, 2 Drunken Rat; null = grup
  metric      text not null,
  value       numeric not null,
  unit        text not null default 'RON' check (unit in ('RON', 'pct', 'count', 'days')),
  source      text not null default 'agent' check (source in ('symbai', 'saga', 'manual', 'agent', 'banca')),
  updated_at  timestamptz not null default now(),
  primary key (day, location_id, metric)
);
create index cfo_metrics_metric_day on cfo_metrics (metric, day desc);

-- Ținte / buget, ca indicatorii să poată fi comparați cu ceva
create table cfo_targets (
  period_start date not null,
  period_end   date not null,
  location_id  smallint,
  metric       text not null,
  value        numeric not null,
  note         text,
  primary key (period_start, location_id, metric)
);

-- ---------- Rulările agentului (audit) ----------
create table cfo_runs (
  id           uuid primary key default gen_random_uuid(),
  kind         cfo_report_kind not null,
  period_start date not null,
  period_end   date not null,
  status       cfo_run_state not null default 'running',
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  model        text,
  sources_read jsonb not null default '[]'::jsonb,
  errors       jsonb not null default '[]'::jsonb,
  data_gaps    jsonb not null default '[]'::jsonb
);

comment on column cfo_runs.data_gaps is
  'Ce n-a putut citi agentul. Regula lui: nu estima în tăcere — scrie aici ce lipsește.';

-- ---------- Alerte ----------
create table cfo_alerts (
  id              uuid primary key default gen_random_uuid(),
  run_id          uuid references cfo_runs(id) on delete set null,
  dedupe_key      text not null unique,
  severity        cfo_severity not null,
  type            text not null,
  location_id     smallint,
  title           text not null,
  message         text not null,
  amount_ron      numeric,
  evidence        jsonb not null default '{}'::jsonb,
  status          cfo_alert_state not null default 'new',
  created_at      timestamptz not null default now(),
  acknowledged_by text,
  acknowledged_at timestamptz,
  resolution_note text
);

comment on column cfo_alerts.dedupe_key is
  'Aceeași problemă nu devine o alertă nouă la fiecare rulare. O alertă deja văzută sau rezolvată nu se suprascrie.';

create index cfo_alerts_open on cfo_alerts (status, severity, created_at desc);

-- ---------- Recomandări ----------
create table cfo_recommendations (
  id               uuid primary key default gen_random_uuid(),
  run_id           uuid references cfo_runs(id) on delete set null,
  dedupe_key       text not null unique,
  category         cfo_rec_kind not null,
  location_id      smallint,
  title            text not null,
  rationale        text not null,
  impact_ron_month numeric,
  impact_note      text,
  effort           text check (effort in ('mic', 'mediu', 'mare')),
  risk             text check (risk in ('mic', 'mediu', 'mare')),
  owner            text,
  due_date         date,
  decision_needed  text not null,
  status           cfo_rec_state not null default 'proposed',
  decided_by       text,
  decided_at       timestamptz,
  decision_note    text,
  review_on        date,
  outcome          text,
  outcome_ron      numeric,
  created_at       timestamptz not null default now()
);

comment on column cfo_recommendations.decision_needed is
  'Întrebarea concretă pentru Andrei și Alex. O recomandare fără o decizie clar formulată nu e o recomandare.';
comment on column cfo_recommendations.review_on is
  'Când verifică agentul rezultatul. Se pune automat la 30 de zile după aprobare.';

create index cfo_recommendations_open on cfo_recommendations (status, created_at desc);

-- ---------- Rapoarte ----------
create table cfo_reports (
  id           uuid primary key default gen_random_uuid(),
  run_id       uuid references cfo_runs(id) on delete set null,
  kind         cfo_report_kind not null,
  period_start date not null,
  period_end   date not null,
  headline     text not null,
  status_light cfo_severity not null,
  body_md      text not null,
  kpis         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  unique (kind, period_start, period_end)
);

-- ---------- Registrul deciziilor ----------
create table cfo_decisions (
  id                uuid primary key default gen_random_uuid(),
  recommendation_id uuid references cfo_recommendations(id) on delete cascade,
  alert_id          uuid references cfo_alerts(id) on delete cascade,
  decided_by        text not null,
  decision          text not null check (decision in ('approved', 'rejected', 'postponed', 'comment', 'seen', 'resolved', 'dismissed')),
  note              text,
  created_at        timestamptz not null default now()
);

-- ---------- Context: regulile confirmate de voi ----------
-- Agentul le citește la fiecare rulare. Ce scrieți aici bate ce deduce el.
create table cfo_context (
  key        text primary key,
  value      text not null,
  added_by   text not null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Când o recomandare e aprobată, programează verificarea rezultatului la +30 zile
create or replace function cfo_set_review_date() returns trigger
language plpgsql as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    new.decided_at := coalesce(new.decided_at, now());
    new.review_on  := coalesce(new.review_on, (now() + interval '30 days')::date);
  end if;
  return new;
end $$;

create trigger cfo_recommendations_review
  before update on cfo_recommendations
  for each row execute function cfo_set_review_date();

-- =====================================================================
-- Acces: numai administratorii. Agentul scrie prin funcția de pe server,
-- cu cheia de serviciu, care sare peste RLS.
-- =====================================================================
alter table cfo_metrics         enable row level security;
alter table cfo_targets         enable row level security;
alter table cfo_runs            enable row level security;
alter table cfo_alerts          enable row level security;
alter table cfo_recommendations enable row level security;
alter table cfo_reports         enable row level security;
alter table cfo_decisions       enable row level security;
alter table cfo_context         enable row level security;

create policy cfo_metrics_owner on cfo_metrics
  for select using (current_staff_role() = 'owner');
create policy cfo_targets_owner on cfo_targets
  for all using (current_staff_role() = 'owner') with check (current_staff_role() = 'owner');
create policy cfo_runs_owner on cfo_runs
  for select using (current_staff_role() = 'owner');
create policy cfo_alerts_owner on cfo_alerts
  for select using (current_staff_role() = 'owner');
create policy cfo_alerts_ack on cfo_alerts
  for update using (current_staff_role() = 'owner') with check (current_staff_role() = 'owner');
create policy cfo_recommendations_owner on cfo_recommendations
  for select using (current_staff_role() = 'owner');
create policy cfo_recommendations_decide on cfo_recommendations
  for update using (current_staff_role() = 'owner') with check (current_staff_role() = 'owner');
create policy cfo_reports_owner on cfo_reports
  for select using (current_staff_role() = 'owner');
create policy cfo_decisions_owner on cfo_decisions
  for all using (current_staff_role() = 'owner') with check (current_staff_role() = 'owner');
create policy cfo_context_owner on cfo_context
  for all using (current_staff_role() = 'owner') with check (current_staff_role() = 'owner');

grant select on cfo_metrics, cfo_targets, cfo_runs, cfo_alerts,
  cfo_recommendations, cfo_reports, cfo_decisions, cfo_context to authenticated;
grant insert, update, delete on cfo_targets, cfo_decisions, cfo_context to authenticated;
grant update on cfo_alerts, cfo_recommendations to authenticated;

-- =====================================================================
-- Reguli de pornire — faptele pe care Andrei le-a confirmat deja, ca agentul
-- să nu le „descopere" la fiecare rulare ca pe niște probleme.
-- =====================================================================
insert into cfo_context (key, value, added_by) values
  ('wolt_glovo',
   'Wolt și Glovo își rețin comisionul automat din viramente. Facturile lor apar neplătite în Symbai, dar NU sunt datorii.',
   'andrei'),
  ('cash_and_carry',
   'Metro, Selgros, Kaufland, Lidl, Carrefour și Auchan se plătesc cash sau cu cardul la casă. Soldurile lor din Symbai sunt plăți neînregistrate, nu datorii.',
   'andrei'),
  ('ulei_prajit',
   'Uleiul de prăjit nu e în rețete. Apare ca consum neexplicat, circa 3.500 lei pe lună, până se introduce bonul lunar de consum.',
   'andrei'),
  ('linie_credit_ing',
   'Linia de credit ING (Extra''ROL) se trage și se rambursează zilnic. Rambursările mari NU sunt cheltuieli. Ratele reale de credit sunt la BT, ProCredit și BRD, circa 21.000 lei pe lună.',
   'andrei'),
  ('cost_personal',
   'P&L-ul din Symbai are la personal doar salariul brut din state. Costul real e mai mare. Cifra reală o dă Andrei; nu o estima și nu propune moduri de plată în afara statelor.',
   'andrei'),
  ('sezonalitate',
   'Iarna (oct–apr) Astur e sub pragul de rentabilitate; vara (mai–sep) se acoperă. Compară mereu cu aceeași lună din anul trecut, nu doar cu luna anterioară.',
   'andrei'),
  ('avansuri_trezorerie',
   'Avansurile de trezorerie (cont 542) pe numele unui asociat se raportează lunar, transparent, ambilor asociați.',
   'andrei'),
  ('masa_personalului',
   'Masa personalului trece azi prin „din partea casei", care e canalul pentru clienți și strică P&L-ul. Se știe, e în lucru. Nu o raporta ca descoperire nouă la fiecare rulare.',
   'andrei');
