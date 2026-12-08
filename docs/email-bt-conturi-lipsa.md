# Două e-mailuri de trimis — conturi BT lipsă din sesiunea autorizată

**N-am conector de e-mail, nu pot trimite eu.** Copiază textul și trimite-l tu.

Adrese:

- **Enable Banking:** `support.api@enablebanking.com` — adresa din changelog-ul lor oficial
  (martie 2026). E singura adresă tehnică pe care am putut-o verifica. Dacă ai acces în
  panoul lor de control, formularul de suport de acolo e și mai sigur, pentru că atașează
  automat application_id-ul.
- **Banca Transilvania:** **n-am găsit nicio adresă de e-mail pentru echipa PSD2/API.**
  Pagina lor de „Developer Support" dă doar telefon: **0264 308 028** (sau ***8028*** din
  rețele românești), **0264 303 003** din afară. Nu inventez o adresă. Trimite mesajul BT
  pe una din căile astea, în ordinea asta:
  1. **mesaj securizat în BT24** (ești client business — ajunge la cineva care are dosarul firmei);
  2. **consilierul tău de relații business** de la BT, pe e-mailul lui;
  3. telefon la numerele de mai sus, cerând explicit echipa PSD2 / API / Open Banking.

Semnează cu datele tale (nume, firmă, CUI, telefon). N-am pus niciun date personale în text.

---

## 1. Enable Banking (în engleză)

**Subject:** Authorized BT (Banca Transilvania, RO) session returns zero accounts — session IDs inside

Hello,

We have a live integration with your API and ING Romania works correctly on it
(two accounts, balances and transactions sync every night). Banca Transilvania does not:
the authorization completes, the session comes back `AUTHORIZED`, but it contains no
accounts at all.

Two sessions, both for Banca Transilvania (RO), both `psu_type: business`:

| Session ID | Authorized (UTC) | status | closed | valid_until | accounts | accounts_data |
|---|---|---|---|---|---|---|
| `7bacf2e2-f995-466f-a65b-1b03638c3dc3` | 2026-12-08 10:52:43 | AUTHORIZED | null | 2027-06-06 10:46:56 | 0 | 0 |
| `13bbff2e-81aa-419b-a834-471cfc5f16da` | 2026-12-08 11:10 | AUTHORIZED | null | 2027-06-06 | 0 | 0 |

What we can confirm from our side:

- The user selected **two accounts** in the bank's consent screen, both times.
- `GET /sessions/{id}` returns the fields `status`, `accounts`, `accounts_data`, `aspsp`,
  `psu_type`, `psu_id_hash`, `access`, `created`, `authorized`, `closed` — with `accounts`
  and `accounts_data` both empty arrays.
- On the second attempt we sent `access.accounts` explicitly in `POST /auth` (the IBAN
  list, including `RO60BTRLRONCRT0504814901`). Same result: zero accounts.
- The session is not closed and does not expire until June 2027.
- The exact same code path, with the same credentials and the same application, returns
  two accounts for ING Romania.

Questions:

1. Is this expected behaviour for Banca Transilvania business (corporate) consents —
   does BT require a separate onboarding, contract or account-list step for `psu_type: business`?
2. Can you see, on your side, what BT returned for these two sessions? If BT returned an
   account list and it was dropped, we would like to know; if BT returned nothing, we will
   take it to the bank with your log reference.
3. Is there anything we should change in the `POST /auth` request for BT — a different
   `psu_type`, a different `access` object, or a required `credentials` / `psu_id` field?

Thank you,
[numele tău]
[firma, CUI]
[telefon]

---

## 2. Banca Transilvania (în română)

**Subiect:** PSD2 / Open Banking — consimțământ autorizat fără conturi (business) — Drunken Rat SRL

Bună ziua,

Firma noastră (**Drunken Rat SRL**, CUI [completează]) folosește un furnizor autorizat de
servicii de informare asupra conturilor (AISP) — **Enable Banking** — pentru a citi automat
soldurile și extrasele conturilor firmei. Pe ING România funcționează corect. Pe Banca
Transilvania nu.

Ce se întâmplă: autorizarea în BT24 se încheie cu succes, ați bifat **două conturi** ale
firmei, iar consimțământul apare ca **autorizat și valabil până la 06.06.2027**. Dar lista
de conturi pe care banca o întoarce furnizorului este **goală** — zero conturi. Deci nu
putem citi nici solduri, nici tranzacții.

Am încercat de două ori, pe 08.12.2026, la 10:52 și la 11:10. Ambele consimțăminte sunt
active, niciunul nu e închis, ambele pe tip de utilizator **business**. La a doua încercare
furnizorul a cerut explicit conturile după IBAN, inclusiv **RO60BTRLRONCRT0504814901** —
rezultatul a fost același.

Vă rog să ne spuneți:

1. Pentru **conturi de firmă (business)**, BT cere o înrolare, un contract sau o
   activare separată pentru accesul PSD2 al unui AISP? Dacă da, ce trebuie semnat și unde?
2. Există o setare în BT24 (drepturi de utilizator, mandat, limitare pe conturi) care face
   ca un consimțământ autorizat să nu returneze niciun cont? Utilizatorul care a autorizat
   are drepturi complete pe conturile firmei.
3. Puteți verifica în jurnalele dumneavoastră ce a returnat BT pentru cele două
   consimțăminte din 08.12.2026 (10:52 și 11:10)?

Vă pot trimite identificatorii tehnici ai celor două sesiuni, dacă echipa PSD2 îi cere.

Mulțumesc,
[numele tău]
[funcția], Drunken Rat SRL
[telefon]

---

## Surse pentru adrese

- Enable Banking, changelog oficial martie 2026 (dă `support.api@enablebanking.com`):
  <https://enablebanking.com/blog/2026/04/08/enable-banking-changelogmarch-2026>
- Banca Transilvania, pagina Developer Support (doar telefoane, fără e-mail):
  <https://www.bancatransilvania.ro/en/developer-support>
- Portalul de dezvoltatori BT, listat de terți ca `apistorebt.ro` — **neconfirmat de pe
  site-ul băncii**, n-am putut deschide domeniul din sesiunea asta:
  <https://bankio.ro/open-banking/bt/>
