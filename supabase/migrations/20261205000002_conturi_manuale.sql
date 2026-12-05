-- =====================================================================
-- Conturi ținute manual, lângă cele citite automat de la bancă.
--
-- De ce: ProCredit nu e acoperit de Enable Banking (verificat pe 5 dec 2026 —
-- 28 de bănci pe România, ProCredit nu e printre ele). Acolo firma are un
-- credit, iar rata se vede plecând din ING. Soldul creditului îl scrie Andrei
-- din când în când, ca să nu lipsească din tablou doar pentru că o bancă n-are
-- integrare.
--
-- Un cont manual nu se sincronizează niciodată: sincronizarea lucrează numai pe
-- conturile care au `eb_account_uid`, iar astea n-au.
-- =====================================================================

alter table bank_accounts
  add column is_manual boolean not null default false;

comment on column bank_accounts.is_manual is
  'Cont scris de om, nu citit de la bancă. Nu intră în sincronizare și soldul lui e vechi de când a fost scris ultima dată.';

-- Creditele sunt datorii, nu bani în cont.
alter table bank_accounts drop constraint bank_accounts_account_type_check;
alter table bank_accounts add constraint bank_accounts_account_type_check
  check (account_type in ('checking', 'savings', 'credit_line', 'loan', 'cash'));

comment on column bank_accounts.account_type is
  'loan = credit cu rate; credit_line = linie de credit (ING Extra''ROL). Amândouă sunt datorii: se scot din totalul de bani prin include_in_total = false.';

-- Instituțiile scrise de om n-au sesiune la Enable Banking.
alter table bank_institutions
  add column is_manual boolean not null default false;

-- Administratorii pot adăuga și șterge conturi manuale. Pe cele citite de la
-- bancă nu se poate scrie din aplicație: alea vin doar prin funcția de pe server.
create policy bank_institutions_manual_write on bank_institutions
  for insert with check (current_staff_role() = 'owner' and is_manual);
create policy bank_institutions_manual_edit on bank_institutions
  for update using (current_staff_role() = 'owner' and is_manual)
  with check (current_staff_role() = 'owner' and is_manual);
create policy bank_institutions_manual_delete on bank_institutions
  for delete using (current_staff_role() = 'owner' and is_manual);

create policy bank_accounts_manual_write on bank_accounts
  for insert with check (current_staff_role() = 'owner' and is_manual);
create policy bank_accounts_manual_delete on bank_accounts
  for delete using (current_staff_role() = 'owner' and is_manual);

-- Istoricul soldului se scrie și pentru conturile manuale, ca să existe o curbă
-- și acolo unde cifra vine de la om.
create policy bank_balances_manual_write on bank_balances_history
  for insert with check (
    current_staff_role() = 'owner'
    and exists (select 1 from bank_accounts a where a.id = account_id and a.is_manual)
  );

grant insert, delete on bank_institutions, bank_accounts to authenticated;
grant insert on bank_balances_history to authenticated;
