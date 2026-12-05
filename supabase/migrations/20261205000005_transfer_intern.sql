-- Mișcările între conturile proprii ale firmei.
--
-- Pe 4 dec 2026, ING a acoperit un sold negativ de pe contul de POS luând 50 de
-- lei din contul principal. Amândouă capetele vin cu eticheta „Unauthorised
-- negative balance set-off", pe care o încadram ca linie de credit — deci un
-- transfer intern se amesteca exact cu lucrul pe care agentul îl ignoră.
--
-- Semnul e clar și nu cere ghicit: în textul plății apare IBAN-ul unui alt cont
-- al firmei. Se marchează la import, cât timp IBAN-ul mai e acolo; la citire
-- nu se mai poate, pentru că tocmai l-am scos din contraparte (altfel fiecare
-- astfel de rând arăta ca un transfer către noi înșine).
alter table bank_transactions
  add column is_internal boolean not null default false;

comment on column bank_transactions.is_internal is
  'Bani mutați între conturile firmei. Nu sunt nici cheltuială, nici încasare — citite ca atare ar dubla și ieșirile, și intrările.';
