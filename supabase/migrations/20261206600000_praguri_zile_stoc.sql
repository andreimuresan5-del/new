-- Pragurile zilelor de stoc, ca ținte editabile.
--
-- Până acum erau scrise în cod, iar agentul le avea scrise în instrucțiunile
-- lui: două locuri care se depărtează unul de altul fără ca nimeni să observe.
-- Acum stau aici, iar aplicația le citește de aici.
--
-- `value` e linia desenată peste bară — unde vrem să ajungem. `warn_value` și
-- `crit_value` sunt pragurile culorii: până în warn verde, până în crit
-- galben, peste crit roșu. La bar nu coincid: ținta e 15 zile, dar galbenul
-- începe abia la 21.
--
-- Perioada e lungă dinadins: pragurile astea nu se renegociază lunar.
insert into cfo_targets (period_start, period_end, location_id, metric, value, unit, warn_value, crit_value, note)
values
  ('2026-01-01', '2030-12-31', null, 'stock_days_kitchen', 7,  'days', 7,  10, 'bucătării: ținta 7 zile; galben peste 7, roșu peste 10'),
  ('2026-01-01', '2030-12-31', null, 'stock_days_bar',     15, 'days', 21, 30, 'baruri: ținta 15 zile; galben peste 21, roșu peste 30'),
  ('2026-01-01', '2030-12-31', null, 'stock_days_tobacco', 14, 'days', 14, 30, 'tutun: ținta 14 zile; galben peste 14, roșu peste 30')
on conflict (period_start, location_id, metric) do update
  set value = excluded.value,
      unit = excluded.unit,
      warn_value = excluded.warn_value,
      crit_value = excluded.crit_value,
      note = excluded.note;
