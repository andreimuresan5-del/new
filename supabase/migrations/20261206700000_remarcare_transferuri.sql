-- Re-marcarea transferurilor între conturile firmei.
--
-- `is_internal` se pune la import, după IBAN-urile conturilor pe care le avem
-- ATUNCI. Când se leagă o bancă nouă, tranzacțiile deja importate rămân
-- marcate greșit: o mutare BT → ING din noiembrie a fost văzută ca încasare,
-- fiindcă pe atunci BT nu era contul nostru. Fără o re-marcare, graficul de
-- intrări și ieșiri ar arăta încasări care nu există și n-ar fi nimic care să
-- spună de ce.
--
-- Semnul rămâne același ca la import: în textul plății apare IBAN-ul unui ALT
-- cont al firmei. Textul se păstrează brut la import, chiar dacă IBAN-ul e
-- scos din contraparte, tocmai ca să se poată citi mai târziu.
create or replace function marcheaza_transferuri_interne()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
  m integer := 0;
begin
  -- 1. IBAN-ul altui cont al nostru, scris în textul plății.
  with marcate as (
    update bank_transactions t
       set is_internal = true
      from bank_accounts a
     where t.is_internal = false
       and a.id <> t.account_id
       and a.iban is not null
       and t.description is not null
       and strpos(replace(upper(t.description), ' ', ''), replace(upper(a.iban), ' ', '')) > 0
    returning t.id
  )
  select count(*) into n from marcate;

  -- 2. Ordonatorul e firma însăși. Se caută doar în contraparte, nu în tot
  -- textul: o decontare de card poate purta numele firmei ca beneficiar, iar
  -- căutată oriunde ar scoate din grafic încasări adevărate.
  with marcate as (
    update bank_transactions t
       set is_internal = true
     where t.is_internal = false
       and t.counterparty ilike '%drunken rat%'
    returning t.id
  )
  select count(*) into m from marcate;

  return n + m;
end;
$$;

comment on function marcheaza_transferuri_interne is
  'Re-marchează transferurile între conturile firmei după lista de conturi de ACUM. De rulat după ce se leagă o bancă nouă; sync-ul o cheamă singur.';
