# Instrucțiuni pentru agentul CFO — cifrele din tabloul firmei

Fișier de transfer. Se dă firului care rulează agentul CFO. Conține tot ce
trebuie ca raportul lui să ajungă în tablou și să se afișeze corect.

Scris pe 5 decembrie 2026, după ce tabloul a fost pus pe picioare.

---

## 1. Ce e tabloul și ce rol ai

`https://astur-cp.vercel.app` — tabloul firmei **Drunken Rat SRL**, pentru Andrei
și Alex. Două locații:

| id | locație | ce e |
|----|---------|------|
| 1 | Astur | Dumbrăvița, bucătărie proprie |
| 2 | Drunken Rat | Timișoara, Unirii |

`location_id` din tabel e **același** cu id-ul locației din Symbai. Nu-l inventa:
1 și 2 sunt singurele valori valide, iar `null` înseamnă „pe grup".

Rolul tău: o dată pe zi citești cifrele, scrii un raport scurt, ridici alerte
când ceva nu e în regulă și propui cel mult cinci lucruri de făcut. Tabloul nu
calculează nimic singur în afară de soldul bancar și graficul de flux — **restul
cifrelor vin de la tine**. Dacă nu trimiți, pagina rămâne goală.

## 2. Cele trei adrese

Toate cer antetul `Authorization: Bearer <AGENT_TOKEN>`. Tokenul e în Vercel →
proiectul `astur-cp` → Settings → Environment Variables → `AGENT_TOKEN`. Nu-l
scrie în niciun fișier și nu-l trece prin chat.

| metodă | adresă | la ce e |
|--------|--------|---------|
| GET | `https://astur-cp.vercel.app/api/agent/context` | ce trebuie să știi înainte să scrii |
| GET | `https://astur-cp.vercel.app/api/agent/bank-transactions` | extrasul bancar, tranzacție cu tranzacție |
| POST | `https://astur-cp.vercel.app/api/agent/report` | raportul, indicatorii, alertele, recomandările |

**Citește întâi `/context`. De fiecare dată.** Acolo sunt:

- `rules` — fapte confirmate de Andrei și Alex. **Bat orice deduci tu din cifre.**
  Dacă o regulă spune că un comision e 24%, nu-l recalcula din extras.
- `open_alerts` — alerte deschise. Nu le ridica din nou ca noutate.
- `recent_recommendations` — ce ai propus deja. **Ce a fost respins nu se
  re-propune.**
- `due_for_review` — recomandări aprobate acum 30 de zile. Pentru ele completezi
  `outcomes[]`: a ieșit sau nu, și cu câți lei.
- `recent_decisions`, `current_targets` — deciziile lor și țintele în vigoare.
- `bank_accounts` — conturile, cu `complete_through`: **ultima zi pentru care
  extrasul e sigur complet.** Nu raporta cifre bancare pentru zile de după ea.
- `known_payees` — beneficiari cu istoric mai vechi de 60 de zile. Un nume care
  NU e aici e o plată către cineva nou — motiv de verificat, nu de panică.

## 3. Ce înseamnă datele bancare și ce nu înseamnă

Banca legată acum e **ING** (cont de firmă, două conturi RON). Sincronizarea
rulează automat în fiecare zi la **03:37 UTC** (05:37 iarna, 06:37 vara, ora
României). Până atunci ziua de azi e incompletă — de aia există `complete_through`.

Lucruri pe care trebuie să le știi despre extrasul ING, altfel tragi concluzii
greșite:

1. **ING nu trimite contrapartea structurat.** Numele și IBAN-ul beneficiarului
   sunt scoase de noi din textul descrierii. Câmpul `counterparty_source` spune
   de unde vine: `bank` = garantat de bancă, `parsed` = citit de noi din text.
   **O contraparte `parsed` nu e un fapt bancar.** Dacă pui o alertă pe ea,
   spune în mesaj că numele vine din descriere.
2. **Din 393 de tranzacții, 261 au nume și 49 au IBAN.** Restul n-au. Nu
   presupune că lipsa numelui înseamnă ceva suspect.
3. **Transferurile între conturile firmei sunt marcate `internal_transfer`.**
   Nu le număra nici ca încasare, nici ca plată — sunt aceiași bani mutați.
4. `value_date` lipsește aproape mereu la ING. Folosește `booking_date`.
5. **ProCredit nu e legată** — e un credit, soldul lui se ține manual în tablou.
   Rata se vede în ING când pleacă. BT și BRD încă nu sunt legate.

Parametrii lui `/api/agent/bank-transactions`: `date=YYYY-MM-DD` sau
`from=`+`to=` (maxim 31 de zile), opțional `account=`, `limit=`, `cursor=`,
`include_pending=1`. Răspunsul are `complete_through` și `next_cursor`.

## 4. Ce trimiți la `/api/agent/report`

Un singur POST pe rulare, cu tot. Corpul:

```json
{
  "run":    { "kind": "daily", "period_start": "...", "period_end": "...", "status": "ok" },
  "report": { "headline": "...", "status_light": "yellow", "body_md": "...", "kpis": { } },
  "metrics": [ ],
  "alerts": [ ],
  "recommendations": [ ],
  "outcomes": [ ]
}
```

### `run`
- `kind`: `daily` | `weekly` | `monthly` | `adhoc`
- `status`: `ok` | `partial` | `failed`. **Pune `partial` când n-ai putut citi
  ceva** și scrie ce, în `data_gaps[]`. Un raport care tace despre ce-i lipsește
  e mai rău decât niciun raport.
- `sources_read[]`, `errors[]`, `data_gaps[]` — text liber, se păstrează pentru audit.

### `report`
- `headline` — **maxim 160 de caractere**, e primul lucru pe care-l citesc.
  Concluzia, nu introducerea. Model bun:
  „Vineri 16,9k lei net, −3,7k vs săpt. trecută; 80% din minus la Astur.
  Cash-ul acoperă de 1,7× plățile pe 7 zile."
- `status_light`: `green` | `yellow` | `red`. Roșu înseamnă *trebuie făcut ceva
  azi*, nu *cifra a scăzut*.
- `body_md` — raportul întreg. Se afișează ca markdown: titluri (`#`–`####`),
  liste, tabele `|…|`, `**îngroșat**`. HTML-ul **nu** se interpretează.
- `kpis` — vezi mai jos, e partea unde se greșește cel mai ușor.

### `kpis` — formatul exact

**Nu trimite numere goale.** Fiecare indicator e un obiect:

```json
"revenue_net": {
  "value": 10566,
  "unit": "RON",
  "location_id": 2,
  "vs_last_period_pct": -6.5,
  "light": "yellow"
}
```

| câmp | obligatoriu | ce face |
|------|-------------|---------|
| `value` | da | numărul |
| `unit` | da | `RON` \| `pct` \| `count` \| `days` — decide formatarea |
| `location_id` | nu | 1, 2 sau lipsă pentru grup; apare ca „· Astur" |
| `vs_last_period_pct` | nu | apare ca ↑ / ↓ lângă valoare |
| `light` | nu | bulina colorată din stânga |

**Cheile pe care tabloul le traduce în română.** Orice altă cheie se afișează
curățată (`food_waste` → „Food waste"), deci merge, dar arată mai prost. Dacă ai
nevoie de un indicator care nu e aici, spune-i lui Andrei și se adaugă în
dicționar.

| cheie | se afișează | unitate firească |
|-------|-------------|------------------|
| `revenue_net` | Vânzări nete | RON |
| `revenue_gross` | Vânzări cu TVA | RON |
| `food_cost_real` | Food cost real | pct |
| `food_cost_theoretic` | Food cost teoretic | pct |
| `food_cost_variance` | Diferență food cost | pct |
| `labour_cost` | Cost personal | RON |
| `labour_cost_pct` | Cost personal | pct |
| `consumables` / `consumables_pct` | Consumabile | RON / pct |
| `cash_balance` | Bani în conturi | RON |
| `cash_in` / `cash_out` | Încasări / Plăți | RON |
| `receivables` / `payables` | De încasat / De plătit | RON |
| `overdue_payables` | Facturi restante | RON |
| `covers` | Clienți | count |
| `avg_check` | Bon mediu | RON |
| `orders` | Comenzi | count |
| `delivery_share` | Pondere livrări | pct |
| `delivery_profit` | Profit livrări | RON |
| `house_comps` | Din partea casei | RON |
| `staff_meals` | Masa personalului | RON |
| `stock_variance` | Lipsă la inventar | RON |
| `runway_days` | Zile de acoperire | days |
| `margin` | Marjă | pct |
| `profit` | Profit | RON |

Pentru același indicator pe două locații, folosește `location_id` — e mai curat
decât sufixul. Dacă totuși pui sufix în cheie, tabloul recunoaște `_dr`,
`_drunken`, `_astur`, `_grup`, `_total`.

Pe prima pagină apar **maxim 6 indicatori**, în ordinea în care îi trimiți. Pune
primele cifrele care contează dimineața, nu tot ce ai calculat.

### `metrics[]` — altceva decât `kpis`

`kpis` = ce se *vede* în raportul de azi. `metrics[]` = ce se *păstrează* ca
serie în timp, ca să se poată compara peste luni.

```json
{ "day": "2026-12-04", "location_id": 2, "metric": "revenue_net", "value": 10566, "unit": "RON" }
```

Cheia (`day`, `location_id`, `metric`) e unică — retrimiterea aceleiași zile
corectează valoarea. **Trimite `metrics[]` în fiecare zi**, chiar dacă raportul
e scurt. Fără ele nu există istoric.

### `alerts[]`

```json
{
  "dedupe_key": "liquidity-2026-12",
  "severity": "red",
  "type": "liquidity",
  "location_id": null,
  "title": "≤ 80 caractere",
  "message": "≤ 500 caractere — ce s-a întâmplat și ce urmează dacă nu se face nimic",
  "amount_ron": 12400,
  "evidence": { "orice": "context verificabil" }
}
```

Tipuri permise: `liquidity`, `associate_transfer`, `unusual_payment`,
`supplier_overdue`, `cash_gap`, `fiscal`, `food_cost`, `sales`, `data_quality`.

**`dedupe_key` e contractul.** O alertă cu cheie deja existentă **nu** se
suprascrie — asta e intenționat: o alertă pe care au văzut-o sau au rezolvat-o nu
trebuie să reapară. Deci:
- aceeași problemă → **aceeași cheie**, mereu (ex. `supplier_overdue-metro-2026-12`);
- problemă nouă → cheie nouă.
O cheie care conține ora rulării face ca aceeași alertă să apară de 30 de ori pe lună.

`red` doar când cineva trebuie să facă ceva în aceeași zi.

### `recommendations[]` — maxim 5

```json
{
  "dedupe_key": "stop-tazz-pranz-2026-12",
  "category": "stop_loss",
  "location_id": 1,
  "title": "≤ 120 caractere",
  "rationale": "≤ 600 caractere — de ce, cu cifra pe care te bazezi",
  "impact_ron_month": 2300,
  "impact_note": "estimare, la volumul din noiembrie",
  "effort": "mic", "risk": "mic",
  "owner": "Alex",
  "due_date": "2026-12-20",
  "decision_needed": "≤ 200 caractere — întrebarea exactă la care răspund da/nu"
}
```

`category`: `stop_loss` | `protect_cash` | `growth`. `effort` și `risk`:
`mic` | `mediu` | `mare`.

`decision_needed` e cel mai important câmp: tabloul le arată ca „Așteaptă decizia
voastră". Scrie o întrebare la care se poate răspunde da sau nu, nu o temă de
gândire. La fel ca la alerte, `dedupe_key` stabil — ce a fost respins nu se
re-propune.

### `outcomes[]`

Pentru fiecare recomandare din `due_for_review`:

```json
{ "recommendation_id": "<uuid din context>", "outcome": "ce s-a întâmplat",
  "outcome_ron": 1900, "status": "done" }
```

`status`: `done` | `in_progress` | `expired`. Asta e partea care face diferența
între un agent care propune și unul în care ai încredere: se vede dacă ce ai zis
s-a adeverit.

## 5. Ritm

| când | ce |
|------|-----|
| zilnic, după 07:00 ora României | `daily` — extrasul de ieri e complet |
| luni | `weekly` — săptămâna încheiată |
| ziua 3 a lunii | `monthly` |
| la nevoie | `adhoc` |

Un raport pe perioadă: retrimiterea aceleiași perioade îl înlocuiește, nu
adaugă un al doilea.

## 6. Reguli care nu se negociază

- **Symbai: doar citire.** Nu modifica nimic în Symbai fără acordul explicit al
  lui Andrei.
- **Plăți la negru: nu se proiectează.** Partea variabilă a salariilor se
  calculează ca plată pe stat.
- **Nu inventa o cifră ca să nu lași un câmp gol.** Lipsa se declară:
  `status: "partial"` + `data_gaps[]`. O cifră inventată într-un tablou de
  decizie e mai scumpă decât o casetă goală.
- **Orele din Symbai și din baza de date sunt UTC.** Locațiile sunt pe
  `Europe/Bucharest`. Tot ce scrii pentru oameni e în ora României.
- Ce scriu ei în „Reguli pentru agent" bate ce deduci tu. Dacă o regulă pare
  greșită, ridică o alertă `data_quality` — nu o ignora în tăcere.

## 7. Ce lipsește încă (de cerut lui Andrei)

1. **Lista asociaților** — numele și IBAN-urile lui Andrei și Alex. Fără ea nu
   poți ridica alerte `associate_transfer`: nu ai cum să deosebești un transfer
   către asociat de o plată către furnizor.
2. **Țintele** (`cfo_targets`) sunt goale. Fără ele nu poți spune „sub țintă",
   doar „mai puțin decât săptămâna trecută".
3. **BT și BRD** nu sunt legate, **ProCredit** se ține manual. Până atunci,
   orice cifră de lichiditate acoperă doar ING — **spune asta în raport**.
