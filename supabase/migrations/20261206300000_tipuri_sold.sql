-- Din ce câmp vine soldul pe care îl afișăm.
--
-- Enable Banking întoarce mai multe solduri pentru același cont: CLBD (sold
-- contabil închis), ITAV (disponibil interimar), XPCD (așteptat) și altele. Noi
-- luam primul din listă după o ordine de preferință și păstram DOAR numărul.
--
-- Asta a devenit o problemă: la ING, contul are legată o linie de credit
-- (Extra'ROL), iar „disponibil" înseamnă bani proprii PLUS linia netrasă.
-- Afișat ca sold, face firma să pară că are jumătate de milion de lei care în
-- realitate sunt credit neatins. Fără tipul soldului nu se poate spune care e
-- care, deci acum îl păstrăm, împreună cu toate variantele primite.

alter table bank_accounts
  add column if not exists balance_type text,
  add column if not exists balances_raw jsonb;

comment on column bank_accounts.balance_type is
  'Tipul soldului afișat (CLBD, ITAV, ...), ca să se știe dacă include linia de credit.';
comment on column bank_accounts.balances_raw is
  'Toate soldurile primite de la bancă la ultima sincronizare, cu tipurile lor.';
