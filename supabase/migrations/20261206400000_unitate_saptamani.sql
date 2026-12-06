-- Unitatea „weeks".
--
-- Acoperirea cu bani se citește în săptămâni, nu în zile: „ne ajung banii 3
-- săptămâni" e o propoziție pe care o înțelege oricine, „21 de zile" cere o
-- împărțire în cap. Agentul trimitea `cash_runway_weeks` cu unitatea `weeks`,
-- iar baza o respingea — iar respingerea unui singur rând pica tot pachetul.

alter table cfo_metrics drop constraint if exists cfo_metrics_unit_check;
alter table cfo_metrics add constraint cfo_metrics_unit_check
  check (unit in ('RON', 'pct', 'count', 'days', 'weeks'));

alter table cfo_targets drop constraint if exists cfo_targets_unit_check;
alter table cfo_targets add constraint cfo_targets_unit_check
  check (unit is null or unit in ('RON', 'pct', 'count', 'days', 'weeks'));
