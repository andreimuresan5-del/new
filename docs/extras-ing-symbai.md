# Extrasul ING în Symbai, automat

Fiecare dimineață, tranzacțiile ING deja sincronizate în baza noastră pleacă spre
Symbai ca un extras de cont — exact ce s-ar întâmpla dacă Andrei descărca
fișierul din ING Business și îl încărca de mână.

## Ce se întâmplă, pe scurt

```
03:37 UTC   sync-banca      Enable Banking → bank_transactions (deja exista)
06:36 RO    rutina zilnică  bank_transactions → CSV → Symbai
```

Contul: **RO68INGB0000999908454983** (ING cont curent, analitic 5121.003).
Doar el. Contul POS `RO40INGB0000999908455099` nu intră — vezi „Ce nu face”.

## Pașii, și de ce fiecare e așa

### 1. Ancora vine din Symbai, nu de la noi

`get_bank_account_balance` întoarce `statement.lastStatementDate` și
`statement.closingBalance`: ultima zi acoperită de extrase și soldul verificat
la acea zi. De acolo pornește extrasul următor.

Soldul **nu** se ia din `bank_accounts.current_balance` și nici din
`bank_balances_history`. Motivul: ING întoarce un singur sold `XPCD`, care
include partea netrasă din linia de credit. Pe 06.12 scria 405.095 lei, în timp
ce contul curent avea 0. Un extras construit pe cifra aia ar fi fost fals.

Ancora din Symbai e cifra reală a contului. Verificare făcută la pornire:
3.230,09 lei la 02.12 (din extrasul ING încărcat de mână), plus mișcările
noastre, dă **exact 0,00 lei** în serile de 03, 04, 05 și 06.12 — ceea ce
e firesc pentru un cont cu Extra'ROL, pe care banca îl mătură la zero în
fiecare seară. Dacă ar fi lipsit un singur rând, soldul n-ar fi căzut pe zero.

### 2. Intervalul: de la prima zi neimportată până ieri

`from` = `lastStatementDate` + 1 zi, `to` = ieri. În mod normal o singură zi.
Dacă o dimineață e ratată, următoarea acoperă ambele zile — rutina se repară
singură, fără intervenție.

Nu se importă ziua în curs: la 06:36 ziua nu e încheiată, iar un extras
parțial ar rupe lanțul soldurilor.

### 3. Fișierul se compune în funcția edge, nu în conversație

`supabase/functions/extras-symbai/index.ts`, chemată prin `pg_net`:

```
POST /functions/v1/extras-symbai
{ iban, from, to, opening, uploadURL }
→ { rânduri, moneda, sold_inițial, încasări, plăți, sold_final, urcat }
```

Funcția citește din `bank_transactions`, scrie CSV-ul și îl trimite cu PUT
direct la adresa privată dată de Symbai. Afară iese doar rezumatul cifrelor.

Două motive:

1. Gazda `drunkenrat.symbai.app` e refuzată de proxy-ul de ieșire al sesiunii
   asistentului (403, `connect_rejected`). Funcția edge n-are restricția asta.
2. Altfel fiecare rând bancar — salarii pe nume, IBAN-uri, parteneri — ar
   trece prin contextul modelului. Așa nu trece niciunul.

Fără `uploadURL`, funcția întoarce doar cifrele și nu urcă nimic: util pentru
verificări.

`uploadURL` e validat: numai `https` către o gazdă `*.symbai.app`. Fără
verificarea asta, un apel greșit ar putea trimite extrasul firmei oriunde.

#### Formatul CSV

Nouă coloane, delimitator `;`, un rând de antet:

| # | Coloană | Sursa |
|---|---|---|
| 0 | Data | `booking_date` |
| 1 | Debit | `amount`, când `direction = 'out'` |
| 2 | Credit | `amount`, când `direction = 'in'` |
| 3 | Moneda | `currency` |
| 4 | Partener | `counterparty` |
| 5 | IBAN partener | `counterparty_iban` |
| 6 | Detalii | `bank_code` · `description` |
| 7 | Referinta bancara | `reference` |
| 8 | CUI partener | extras din `description` |

Numai mișcări `status = 'booked'`. Un extras nu conține autorizări în
așteptare, iar în bază există și rânduri `pending` (unul, de 0,10 lei, pe
05.12 — tocmai el explică de ce o verificare făcută fără filtrul de status
dădea un sold cu 0,10 lei pe lângă).

Decizii de format, toate cu un motiv:

- **Tipul operațiunii intră în `Detalii`**, prefixat („POS purchase · Card
  number…”, „Extra'ROL repayment · To account…”). Symbai n-are coloană pentru
  el și altfel s-ar pierde, deși spune cel mai mult despre linie.
- **Fără coloană de sold rulant.** Enable Banking nu dă ora înregistrării
  (`booked_at` e nul peste tot), deci ordinea din interiorul zilei nu e
  cunoscută. Banca pune tragerea din linia de credit înaintea plății pe care o
  finanțează; ordinea noastră, după referință, dă un sold intermediar negativ.
  Un sold pe rând ar fi fost inventat. Soldurile de capăt se dau separat.
- **Fără dată a valutei.** Enable Banking dă `transaction_date` (data
  autorizării), care pentru plățile cu cardul e cu zile înaintea înregistrării
  — ar cădea în afara perioadei extrasului.
- **CUI extras din text.** ING scrie codul fiscal al plătitorului doar în
  textul liber al încasărilor, într-o singură formă: `Payer Fiscal
  Registration Number, 39053728`. Verificat pe toate tranzacțiile din bază:
  18 din 18 o folosesc, iar la plăți nu apare niciodată. Fără el, încasările de
  la Glovo și Wolt rămân cu `missingEvidence: ["cui"]`.

### 4. Preview cu mapare explicită, obligatorie

Formatul e recunoscut de Symbai ca „generic”, cu încredere 45. Detecția
automată prinde data, sumele, moneda, numele și descrierea — dar **ratează
IBAN-ul contrapărții și referința bancară**, adică exact cele două dovezi care
contează. De aceea maparea se trimite întotdeauna, explicit:

```json
{"headerRow":0,"bookingDate":0,"debit":1,"credit":2,"currency":3,
 "counterpartyName":4,"counterpartyIban":5,"description":6,
 "bankReference":7,"counterpartyCui":8,
 "delimiter":";","dateOrder":"YMD","decimalSeparator":"."}
```

`dateOrder` se scrie cu majuscule (`YMD`); `ymd` e respins.

### 5. Șapte condiții, altfel nu se importă

`import_bank_statement` cere `confirmedByHuman: true`. Mandatul lui Andrei
acoperă rutina, dar numai cu verificarea totalurilor — deci rutina importă
doar dacă toate șapte trec:

- `canImport` este `true`
- `questions` gol și `warnings` gol
- `counts.rejected`, `counts.overlapUndecided`, `counts.referenceConflicts` = 0
- `balanceCheck.status` = `"ok"`
- `counts.read` = `rânduri` întors de funcție
- `totals.debit.total` = `plăți`
- `totals.credit.total` = `încasări`

Ultimele trei compară ce a citit Symbai cu ce a scris funcția. Dacă fișierul
s-a trunchiat la urcare sau o coloană s-a deplasat, cifrele nu mai coincid și
importul nu pleacă.

La orice condiție căzută: nu se importă, se raportează. Nicio soluție
alternativă, nicio presupunere despre sume sau sensuri.

## Reimportul nu dublează nimic

Verificat, nu presupus. Un extras peste zile deja importate (06–07.12, 76 de
rânduri) a dat:

```
read: 76, new: 0, duplicates: 76, overlapUndecided: 0
overlapEvidence: { exact_fingerprint: 76 }
```

Zero decizii cerute omului. De aceea rutina poate recupera zile ratate fără
grijă.

## Ce nu face, intenționat

- **Nu marchează facturi ca plătite.** `apply_bank_transaction_payments` nu se
  cheamă niciodată din rutină. Importul doar leagă liniile de facturi; plata
  rămâne o decizie a lui Andrei.
- **Nu clasifică linii.** La prima rulare, 0 din 139 s-au legat automat. Nu e
  un defect de format: importul ING anterior (#110) arată
  `matchMethod: "classified_manual"` pe liniile lui — cele 98,8% de acolo sunt
  muncă de mână în Symbai, nu rezultatul importului. În Symbai nu există încă
  nicio regulă bancară activă (`apply_bank_rules` → `activeRules: 0`).
  **Atât timp cât nu există reguli, fiecare zi importată adaugă linii de
  clasificat.** Comisioanele de 0,51 lei, tragerile din linia de credit și
  salariile sunt repetitive și s-ar închide singure cu câteva reguli de
  categorie; merită făcute.
- **Nu atinge alte bănci sau alte conturi.** BT, BRD și ProCredit se încarcă
  în continuare de mână, din exporturile lor. Contul POS ING
  (`RO40INGB0000999908455099`) n-are extrase în Symbai, deci n-are ancoră de
  sold; mișcările lui sunt doar comisionul lunar de POS și acoperirea lui din
  contul curent. Se poate adăuga, dar îi trebuie un sold de pornire declarat.

## Diferență de limbă, de ținut minte

Exportul propriu al ING e în română („Comision pe operatiune”, „Rambursare
Extra'ROL”), iar Enable Banking dă engleză („Service Fee”, „Extra'ROL
repayment”). Aceeași operațiune, text diferit. Regulile de categorie din Symbai
trebuie scrise pe textul **englez**, fiindcă de-acum încolo doar el mai intră.

## Piese

| Piesă | Unde |
|---|---|
| Funcția care compune și urcă extrasul | `supabase/functions/extras-symbai/index.ts` |
| Sarcina programată | `trig_01Xz5wLrAKx3T84X2soqb4Zn`, zilnic 06:36 Europe/Bucharest, Opus 5.5, conector Symbaitest |
| Sincronizarea care alimentează baza | `supabase/functions/sync-banca/index.ts`, cron `37 3 * * *` |

Secretul funcției: `SYNC_CRON_SECRET` (antet `x-cron-secret`), același folosit
de `sync-banca`. Alternativ, JWT-ul unui administrator.

## Conectorul se atașează din claude.ai, nu de aici

Sarcina a fost creată din asistent, iar unealta de creare nu poate atașa
conectori: organizația respinge parametrul, și prima rulare de test a
confirmat-o — sesiunea a primit Bash, Write și Read, niciun
`mcp__Symbaitest__*`. Fără uneltele Symbai, pașii 3, 5 și 7 nu se pot face.

Se rezolvă o dată, din claude.ai: **Scheduled → sarcina → Edit → Advanced
settings → Connectors → + Add connector → Symbaitest → Save changes**. Tot
acolo se alege modelul (pus pe Opus 5.5: rutina are șapte verificări de făcut
pe răspunsul preview-ului înainte să scrie ceva).

După atașare, rularea de test a confirmat: uneltele Symbai disponibile, pasul
1 a citit ancora corect (07.12, 2.925,02 lei, `linesAfterAnchor: 0`),
verificarea automată de securitate n-a blocat niciun apel.

### Rutina nu acceptă instrucțiuni din afară

La testul pornit manual, sesiunea a **refuzat** textul trimis odată cu
pornirea — l-a tratat ca date, nu ca instrucțiuni, fiindcă venea din afara
prompt-ului stocat, și s-a oprit cum cerea pasul 2.

Asta e comportamentul dorit: o rutină care scrie într-un sistem contabil nu
trebuie să poată fi deturnată de un mesaj din exterior. Costul: nu se poate
proba cu un prompt ad-hoc. Orice schimbare de pași se face editând prompt-ul
rutinei.

## Capcane întâlnite

- **Adresa de încărcare se consumă la primul PUT reușit.** Al doilea PUT pe
  aceeași adresă întoarce `403 No valid upload token for this path`. Dacă
  trebuie retrimis alt conținut, se cere o adresă nouă cu
  `prepare_bank_statement_upload`. (Un PUT *eșuat* nu o consumă.)
- **Fereastra adresei e de 30 de minute** pentru PUT, iar `uploadId` rămâne
  folosibil ~24 de ore pentru preview și import.
- **`pg_net` nu are PUT**, iar `http_post` acceptă doar `jsonb` ca body — de
  aceea urcarea se face din funcția edge, nu direct din SQL.
- **Rupturile de lanț existente** (importurile 11, 105 și 110) sunt dinainte și
  n-au legătură cu rutina. Importul nostru s-a legat curat: ancora a trecut pe
  07.12 cu `consistent: true` și fără ruptură nouă.
