// Supabase Edge Function: scrie un extras CSV din tranzacțiile deja sincronizate
// și îl urcă direct la Symbai, pe adresa privată dată de
// `prepare_bank_statement_upload`.
//
// De ce există: adresa de încărcare a Symbai nu e accesibilă din sesiunea
// asistentului (proxy-ul de ieșire o refuză), iar trecerea extrasului prin
// conversație înseamnă că fiecare rând bancar — salarii, parteneri, IBAN-uri —
// ajunge în contextul modelului. Aici nu ajunge: funcția citește din bază,
// compune fișierul și îl trimite, iar afară iese doar rezumatul cifrelor.
//
// Fluxul complet al importului zilnic:
//   1. Symbai: prepare_bank_statement_upload(fileName) → uploadId + uploadURL
//   2. funcția asta: POST { iban, from, to, opening, uploadURL }
//   3. Symbai: preview_bank_statement(fileName, uploadId, solduri)
//   4. Symbai: import_bank_statement(…, confirmedByHuman)
//
// Soldul inițial NU se ghicește: vine din Symbai
// (get_bank_account_balance → statement.closingBalance la ziua anterioară),
// ca lanțul de extrase să rămână continuu și controlul de sold să aibă sens.
//
// Fișierul nu are coloană de sold rulant: Enable Banking nu dă ora înregistrării
// (booked_at e nul), deci ordinea din interiorul zilei nu e cunoscută, iar un
// sold pe rând ar fi inventat. Soldurile de capăt se dau la preview/import.
//
// Pornire:
//   - din cron sau din SQL (pg_net), cu antetul x-cron-secret = SYNC_CRON_SECRET
//   - manual, de către un administrator, cu JWT-ul lui
//
// Deploy: supabase functions deploy extras-symbai
// Secrets: SYNC_CRON_SECRET

import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function esteProprietar(req: Request): Promise<boolean> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return false;
  const { data: profile } = await admin
    .from("staff_profiles").select("role").eq("id", data.user.id).maybeSingle();
  return profile?.role === "owner";
}

// Opt coloane, în ordinea pe care o primește Symbai prin `mapping` explicit
// (vezi docs/extras-ing-symbai.md). Formatul generic e recunoscut cu încredere
// mică, așa că nu ne bazăm pe detecția automată: ea rata IBAN-ul contrapărții.
//
// Tipul operațiunii ING („POS purchase”, „Amount debited from credit line”,
// „Extra'ROL repayment”) intră în descriere, nu într-o coloană separată:
// Symbai nu are slot pentru el și altfel s-ar pierde.
//
// Data valutei lipsește intenționat: Enable Banking dă `transaction_date`
// (data autorizării), care pentru plățile cu cardul e cu zile înaintea
// înregistrării și ar cădea în afara perioadei extrasului.
const CAP = [
  "Data",
  "Debit",
  "Credit",
  "Moneda",
  "Partener",
  "IBAN partener",
  "Detalii",
  "Referinta bancara",
  "CUI partener",
];

// ING scrie codul fiscal al plătitorului în textul liber al încasărilor, într-o
// singură formă („Payer Fiscal Registration Number, 39053728”) — verificat pe
// toate tranzacțiile din bază: 18 din 18 o folosesc, iar la plăți nu apare
// niciodată. Symbai are nevoie de el ca dovadă pentru a recunoaște partenerul;
// fără el, încasările de la Glovo și Wolt rămân cu missingEvidence: ["cui"].
const CUI = /Fiscal Registration Number,\s*([A-Z]{0,2}\d{2,12})/i;

function cuiDin(descriere: string | null): string {
  return descriere ? (descriere.match(CUI)?.[1] ?? "") : "";
}

/** O singură linie, fără ghilimele duble care sparg CSV-ul. */
function curata(text: string | null): string {
  if (text === null || text === undefined) return "";
  return String(text).split(/\s+/).filter(Boolean).join(" ").replace(/"/g, "'");
}

/** Încadrează doar când trebuie; delimitatorul e `;`. */
function celula(valoare: string): string {
  return /[;"\n\r]/.test(valoare) ? `"${valoare.replace(/"/g, '""')}"` : valoare;
}

/** Bani în bani (întregi), ca să nu adunăm în virgulă mobilă. */
function inBani(valoare: string | number): number {
  const n = Math.round(Number(valoare) * 100);
  if (!Number.isFinite(n)) throw new Error(`sumă invalidă: ${valoare}`);
  return n;
}

function dinBani(bani: number): string {
  const semn = bani < 0 ? "-" : "";
  const a = Math.abs(bani);
  return `${semn}${Math.floor(a / 100)}.${String(a % 100).padStart(2, "0")}`;
}

const ZI = /^\d{4}-\d{2}-\d{2}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const secretAșteptat = Deno.env.get("SYNC_CRON_SECRET") ?? "";
  const prinCron = Boolean(secretAșteptat) &&
    req.headers.get("x-cron-secret") === secretAșteptat;
  if (!prinCron && !(await esteProprietar(req))) {
    return json({ error: "unauthorized" }, 401);
  }

  let cerere: Record<string, unknown>;
  try {
    cerere = await req.json();
  } catch {
    return json({ error: "body_invalid" }, 400);
  }

  const iban = String(cerere.iban ?? "").trim().toUpperCase();
  const deLa = String(cerere.from ?? "").trim();
  const panaLa = String(cerere.to ?? "").trim();
  const uploadURL = String(cerere.uploadURL ?? "").trim();
  const deschidereBruta = cerere.opening;

  if (!iban) return json({ error: "iban_lipsă" }, 400);
  if (!ZI.test(deLa) || !ZI.test(panaLa)) {
    return json({ error: "interval_invalid", detalii: "from/to în format YYYY-MM-DD" }, 400);
  }
  if (deLa > panaLa) return json({ error: "interval_inversat" }, 400);
  if (deschidereBruta === undefined || deschidereBruta === null) {
    return json({
      error: "opening_lipsă",
      detalii: "dă soldul de închidere al extrasului anterior, din Symbai",
    }, 400);
  }

  let deschidere: number;
  try {
    deschidere = inBani(deschidereBruta as string | number);
  } catch {
    return json({ error: "opening_invalid" }, 400);
  }

  // Adresa de încărcare trebuie să fie a Symbai, pe https. Fără verificarea asta,
  // un apel greșit ar putea trimite extrasul firmei către orice gazdă.
  if (uploadURL) {
    let gazdă: URL;
    try {
      gazdă = new URL(uploadURL);
    } catch {
      return json({ error: "uploadURL_invalid" }, 400);
    }
    if (gazdă.protocol !== "https:" || !gazdă.hostname.endsWith(".symbai.app")) {
      return json({
        error: "uploadURL_neacceptat",
        detalii: "se acceptă numai https către o gazdă *.symbai.app",
      }, 400);
    }
  }

  const { data: cont, error: eCont } = await admin
    .from("bank_accounts").select("id, iban, name, currency").eq("iban", iban).maybeSingle();
  if (eCont) return json({ error: "cont_eroare", detalii: eCont.message }, 500);
  if (!cont) return json({ error: "cont_necunoscut", iban }, 404);

  // Numai mișcări înregistrate: un extras nu conține autorizări în așteptare.
  //
  // Se citește pe pagini. PostgREST taie orice răspuns la `max_rows` (1.000 pe
  // proiectul ăsta), iar `.limit(5000)` nu ridică plafonul — îl coboară doar
  // dacă e mai mic. O zi are ~30 de mișcări, deci un extras obișnuit încape;
  // dar o recuperare după o pauză mai lungă, sau încă o bancă legată, ar fi
  // tăiat rânduri în tăcere. Controlul de sold ar fi prins-o și importul ar fi
  // fost refuzat — adică oprire, nu dezastru — dar tot n-ar fi mers.
  //
  // Sortarea e totală (zi, apoi referință, care e unică pe cont), altfel
  // ordinea dintre paginile succesive n-ar fi garantată.
  const PAGINA = 1000;
  const rânduri: Record<string, string | null>[] = [];
  for (let start = 0; ; start += PAGINA) {
    const { data, error: eTx } = await admin
      .from("bank_transactions")
      .select(
        "booking_date, direction, amount, currency, counterparty, counterparty_iban, " +
          "description, reference, bank_code",
      )
      .eq("account_id", cont.id)
      .eq("status", "booked")
      .gte("booking_date", deLa)
      .lte("booking_date", panaLa)
      .order("booking_date", { ascending: true })
      .order("reference", { ascending: true })
      .range(start, start + PAGINA - 1);
    if (eTx) return json({ error: "tranzacții_eroare", detalii: eTx.message }, 500);
    const bucata = data ?? [];
    rânduri.push(...bucata as Record<string, string | null>[]);
    if (bucata.length < PAGINA) break;
    if (rânduri.length >= 100_000) {
      return json({ error: "prea_multe_rânduri", rânduri: rânduri.length }, 422);
    }
  }
  if (rânduri.length === 0) {
    return json({ gol: true, iban, perioada: `${deLa} … ${panaLa}`, rânduri: 0 });
  }

  const monede = new Set<string>();
  let intrări = 0;
  let ieșiri = 0;
  let sold = deschidere;
  const linii: string[] = [CAP.join(";")];

  for (const r of rânduri) {
    let sumă: number;
    try {
      sumă = inBani(r.amount as string);
    } catch (e) {
      return json({ error: "sumă_invalidă", referință: r.reference, detalii: String(e) }, 422);
    }
    if (sumă < 0) {
      return json({
        error: "sumă_negativă",
        referință: r.reference,
        detalii: "sensul se ia din direction, nu din semnul sumei",
      }, 422);
    }
    const intrare = r.direction === "in";
    if (!intrare && r.direction !== "out") {
      return json({ error: "sens_necunoscut", referință: r.reference, direction: r.direction }, 422);
    }
    if (intrare) {
      sold += sumă;
      intrări += sumă;
    } else {
      sold -= sumă;
      ieșiri += sumă;
    }
    monede.add(String(r.currency));
    linii.push([
      r.booking_date,
      intrare ? "" : dinBani(sumă),
      intrare ? dinBani(sumă) : "",
      String(r.currency ?? ""),
      curata(r.counterparty as string | null),
      curata(r.counterparty_iban as string | null),
      [curata(r.bank_code as string | null), curata(r.description as string | null)]
        .filter(Boolean).join(" · "),
      curata(r.reference as string | null),
      cuiDin(r.description as string | null),
    ].map(celula).join(";"));
  }

  if (monede.size > 1) {
    return json({ error: "mai_multe_monede", monede: [...monede] }, 422);
  }

  const csv = linii.join("\n") + "\n";
  const rezumat = {
    iban,
    cont: cont.name,
    perioada: `${deLa} … ${panaLa}`,
    rânduri: rânduri.length,
    moneda: [...monede][0],
    sold_inițial: dinBani(deschidere),
    încasări: dinBani(intrări),
    plăți: dinBani(ieșiri),
    sold_final: dinBani(sold),
    octeți: new TextEncoder().encode(csv).length,
  };

  if (!uploadURL) {
    return json({ ...rezumat, urcat: false, detalii: "fără uploadURL, doar cifrele" });
  }

  const put = await fetch(uploadURL, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: csv,
  });
  if (!put.ok) {
    const text = (await put.text().catch(() => "")).slice(0, 400);
    return json({ ...rezumat, urcat: false, put_status: put.status, put_răspuns: text }, 502);
  }

  return json({ ...rezumat, urcat: true, put_status: put.status });
});
