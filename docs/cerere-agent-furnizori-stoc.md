# De trimis agentului CFO

Copiază textul de mai jos. Aplicația e gata — tot ce lipsește e ce trimite el.

---

În raportul săptămânal (`kind: "weekly"`), adaugă o casetă și șapte metrici.
Aplicația le afișează deja; verificat pe 16.12.2026, nu există niciuna în bază.

**Caseta `furnizori-stoc`**, pe tabul `furnizori`, `location_id: null`:

```json
{
  "id": "furnizori-stoc",
  "tab": "furnizori",
  "location_id": null,
  "title": "Furnizori vs stoc",
  "value": 0,
  "unit": "RON",
  "delta_abs": 0,
  "delta_label": "vs săptămâna trecută",
  "light": "green",
  "verdict": "…",
  "details_md": "…"
}
```

`value` = **datorii la furnizorii de marfă − stoc**. Pozitiv înseamnă că marfa
de pe stoc nu acoperă ce e de plătit pentru ea. Se desenează ca o cifră mare,
imediat sub „Restanță furnizori", deci `delta_abs` și `delta_label` se văd.

**Cei șapte metrici**, toți cu `location_id: null`, scriși **duminica** —
`day` = ultima zi a săptămânii raportate:

| metric | unit | ce e |
|--------|------|------|
| `supplier_financing_gap` | RON | golul de finanțare, aceeași cifră ca în casetă |
| `payables_goods` | RON | datorii la furnizorii de marfă |
| `stock_coverage_pct` | pct | cât din datorii acoperă stocul |
| `stock_days_total` | days | zile de stoc, pe tot |
| `supplier_days` | days | zile de furnizor |
| `cash_cycle_days` | days | ciclul de numerar |
| `payables_sales_days` | days | datoriile, în zile de vânzări |

`supplier_financing_gap` e linia desenată și dă zilele graficului: o
săptămână fără el nu apare deloc, chiar dacă ceilalți șase există. Poate fi
negativ.

Dacă poți, trimite-i și retroactiv pentru săptămânile deja încheiate — graficul
are nevoie de mai multe puncte ca să arate o direcție.

**Două lucruri care merg deja și nu trebuie schimbate:**

`furnizori-termene-convenite` e acceptat acum alături de `furnizori-termene`.
Numele nou câștigă. Nu-l schimba înapoi.

Orice casetă nouă cu `tab: "furnizori"` apare de la sine la coada paginii, chiar
înainte să-i facem un loc al ei. Nu se mai pierde nimic în tăcere.
