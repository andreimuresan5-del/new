-- De ce `cfo_metrics` era goală deși agentul trimitea cifre în fiecare zi.
--
-- Tabelul avea PRIMARY KEY (day, location_id, metric). Într-o cheie primară
-- nicio coloană nu poate fi NULL. Dar `location_id` NULL înseamnă exact
-- „pe grup" — și așa vin `cash_balance` și `overdue_payables`. Fiecare astfel
-- de rând era respins.
--
-- Mai rău: se scriu toate într-un singur upsert, deci un singur rând de grup
-- pica TOT pachetul. Iar /api/agent/report doar scria eroarea în consolă și
-- răspundea 200. Agentul primea „am salvat", baza rămânea goală, și nimeni
-- n-avea de unde ști — până când agentul a scris singur în `data_gaps`:
-- „Fără metrics din rularea precedentă".
--
-- Postgres 17 știe `UNIQUE NULLS NOT DISTINCT`: două rânduri cu același
-- (zi, metric) și location_id NULL se consideră același rând. Exact ce trebuie:
-- grupul are o singură valoare pe zi și pe indicator, iar retrimiterea o
-- corectează în loc să adauge un duplicat.

alter table cfo_metrics drop constraint if exists cfo_metrics_pkey;
alter table cfo_metrics alter column location_id drop not null;
alter table cfo_metrics
  add constraint cfo_metrics_cheie
  unique nulls not distinct (day, location_id, metric);

-- `cfo_targets` avea exact aceeași cheie primară și deci aceeași problemă:
-- o țintă pe grup (location_id NULL) nu putea fi scrisă deloc.
alter table cfo_targets drop constraint if exists cfo_targets_pkey;
alter table cfo_targets alter column location_id drop not null;
alter table cfo_targets
  add constraint cfo_targets_cheie
  unique nulls not distinct (period_start, location_id, metric);

-- Unele ținte nu sunt o valoare de atins, ci două praguri: sub galben e bine,
-- peste roșu e grav. Fără ele, „peste prag" n-ar avea ce să însemne.
alter table cfo_targets
  add column if not exists unit text check (unit in ('RON', 'pct', 'count', 'days')),
  add column if not exists warn_value numeric,
  add column if not exists crit_value numeric;

-- `value` era obligatoriu. Un indicator care are doar praguri (cumpărări
-- raportate la vânzări) n-are o țintă de atins, deci n-avea cum să fie scris.
alter table cfo_targets alter column value drop not null;
alter table cfo_targets
  add constraint cfo_targets_are_ceva
  check (value is not null or warn_value is not null or crit_value is not null);

comment on column cfo_targets.value is 'Ținta de atins. Gol când indicatorul are doar praguri.';
comment on column cfo_targets.warn_value is 'Pragul galben.';
comment on column cfo_targets.crit_value is 'Pragul roșu.';

-- Țintele pentru decembrie 2026, puse de Andrei. Toate fără TVA.
insert into cfo_targets (period_start, period_end, location_id, metric, value, unit, warn_value, crit_value, note)
values
  ('2026-12-01', '2026-12-31', 1, 'revenue_net_daily_breakeven', 8400, 'RON', null, null,
   'Pragul zilnic cu programul de iarnă. Cu costurile actuale e ~10.000.'),
  ('2026-12-01', '2026-12-31', 1, 'revenue_net', 200000, 'RON', null, null, 'Astur, lunar.'),
  ('2026-12-01', '2026-12-31', 2, 'revenue_net', 300000, 'RON', null, null, 'Drunken Rat, lunar.'),
  ('2026-12-01', '2026-12-31', null, 'purchases_to_sales', null, 'pct', 40, 45,
   'Cumpărări raportate la vânzări, pe grup. Peste 40% atenție, peste 45% grav.')
on conflict on constraint cfo_targets_cheie do update
  set period_end = excluded.period_end,
      value      = excluded.value,
      unit       = excluded.unit,
      warn_value = excluded.warn_value,
      crit_value = excluded.crit_value,
      note       = excluded.note;

-- Istoricul Astur vine din Syrve (sistemul dinainte de Symbai), importat o
-- singură dată dintr-un fișier. Fără el, „vs anul trecut" n-are ce compara.
alter table cfo_metrics drop constraint if exists cfo_metrics_source_check;
alter table cfo_metrics add constraint cfo_metrics_source_check
  check (source in ('symbai', 'saga', 'manual', 'agent', 'banca', 'import_syrve'));
