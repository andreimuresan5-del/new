-- =====================================================================
-- Detaliile de care are nevoie agentul CFO ca să se uite la tranzacții, nu doar
-- la solduri: data valutei, IBAN-ul contrapărții, referința băncii, codul de
-- tranzacție și starea (înregistrată sau în așteptare).
--
-- Se păstrează și răspunsul brut al băncii (`raw`). Clasificarea pe feluri
-- (transfer, card, comision, linie de credit, decontare POS) se face la citire,
-- nu la import: regulile se vor schimba, iar fără datele originale ar trebui
-- re-importat tot istoricul la fiecare corectură.
--
-- Nu există coloană pentru CUI-ul contrapărții: PSD2 nu îl transmite. A-l ghici
-- din textul plății ar însemna să scriem o presupunere într-un câmp pe care
-- agentul l-ar citi ca pe un fapt.
-- =====================================================================

alter table bank_transactions
  add column value_date       date,
  add column booked_at        timestamptz,
  add column counterparty_iban text,
  add column reference        text,
  add column bank_code        text,
  add column status           text not null default 'booked'
                                check (status in ('booked', 'pending')),
  add column raw              jsonb;

comment on column bank_transactions.value_date is
  'Data valutei, separată de data înregistrării. Pot diferi cu zile la decontări.';
comment on column bank_transactions.booked_at is
  'Ora înregistrării, când banca o dă. ING trimite de regulă doar data, deci rămâne gol.';
comment on column bank_transactions.counterparty_iban is
  'IBAN-ul celeilalte părți, întreg. Se maschează la citire, nu la stocare: mascat în bază, nu s-ar mai putea potrivi niciodată cu un asociat sau un furnizor.';
comment on column bank_transactions.bank_code is
  'Codul de tranzacție al băncii, din care se deduce felul plății.';
comment on column bank_transactions.raw is
  'Răspunsul băncii, ca atare. Ca să putem reclasifica fără să re-importăm.';

create index bank_transactions_status on bank_transactions (status, booking_date desc);

-- Momentul de la care o zi se poate declara completă. Vine din ultima
-- sincronizare reușită a băncii: tot ce s-a terminat înainte de ea e sigur adus.
comment on column bank_institutions.last_synced_at is
  'Ultima sincronizare reușită. Din ea iese `complete_through` pentru agent: ziua dinaintea ei e completă, ziua curentă nu.';
