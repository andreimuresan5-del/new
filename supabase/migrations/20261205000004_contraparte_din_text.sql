-- De unde știm cine e cealaltă parte a unei tranzacții.
--
-- ING nu trimite contrapartea în câmpuri. Verificat pe 393 de tranzacții reale
-- din 5 dec 2026: `creditor` și `debtor` sunt goale la toate, iar
-- `creditor_account` / `debtor_account` conțin IBAN-ul NOSTRU, nu al celuilalt.
-- Numele și IBAN-ul beneficiarului există doar în textul plății.
--
-- Deci se extrag din text. Coloana asta spune de unde vine fiecare, ca agentul
-- să nu trateze o extragere dintr-un text liber ca pe un câmp garantat de bancă.
alter table bank_transactions
  add column counterparty_source text
    check (counterparty_source in ('bank', 'parsed'));

comment on column bank_transactions.counterparty_source is
  'bank = trimis de bancă în câmp; parsed = scos din textul plății; gol = nu se știe cine e cealaltă parte.';
