-- Linia de credit se leagă de CONTUL ei, nu de „contul cu soldul cel mai mare".
--
-- Până acum, linia se scădea din contul cu cel mai mare sold al băncii. La ING
-- nimerea corect, pentru că al doilea cont (POS ···5099) stă pe zero. Dar dacă
-- într-o zi intră bani pe POS, regula ar scădea linia din contul greșit, iar
-- fondurile proprii ar ieși greșite fără ca nimeni să vadă de ce.

alter table cfo_credits
  add column if not exists account_id uuid references bank_accounts(id) on delete set null;

comment on column cfo_credits.account_id is
  'Contul din care se scade linia netrasă. Gol = nu știm, și atunci nu ghicim.';

-- Linia Extra'ROL e legată de contul curent ING ···4983.
update cfo_credits c
set account_id = a.id, updated_at = now()
from bank_accounts a
where c.bank = 'ING' and c.kind = 'linie_credit'
  and a.iban = 'RO68INGB0000999908454983';
