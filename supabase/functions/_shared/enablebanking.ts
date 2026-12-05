// Helper comun Enable Banking: semnare JWT RS256 + fetch autentificat.
// Preluat ca atare din aplicația personală `net worth`, unde rulează în
// producție din iulie 2026.
// Secrets: EB_APP_ID, plus cheia privată, în oricare din două forme:
//   EB_PRIVATE_KEY     — PEM-ul PKCS#8 ca atare, lipit direct (multi-linie)
//   EB_PRIVATE_KEY_B64 — același PEM encodat base64 (forma din `net worth`)
// Prima formă e aici ca să se poată lipi fișierul .pem direct în pagina de
// secrete din Supabase, fără pași de conversie pe calculatorul cuiva.

import { importPKCS8, SignJWT } from "npm:jose@5";

export const EB_BASE = "https://api.enablebanking.com";

function privateKeyPem(): string {
  const raw = Deno.env.get("EB_PRIVATE_KEY");
  if (raw && raw.includes("BEGIN")) {
    // Lipirea dintr-un fișier Windows aduce \r și, uneori, un BOM invizibil la
    // început — amândouă rup parsarea PEM fără un mesaj limpede.
    return raw.replace(/^﻿/, "").replace(/\r\n/g, "\n").trim();
  }
  const b64 = Deno.env.get("EB_PRIVATE_KEY_B64");
  if (b64) return atob(b64.replace(/\s/g, ""));
  throw new Error("Lipsește cheia privată Enable Banking (EB_PRIVATE_KEY sau EB_PRIVATE_KEY_B64)");
}

async function ebJwt(): Promise<string> {
  const key = await importPKCS8(privateKeyPem(), "RS256");
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({ iss: "enablebanking.com", aud: "api.enablebanking.com" })
    .setProtectedHeader({ typ: "JWT", alg: "RS256", kid: Deno.env.get("EB_APP_ID")! })
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
}

export async function ebFetch(path: string, init?: RequestInit): Promise<Response> {
  const jwt = await ebJwt();
  return await fetch(`${EB_BASE}${path}`, {
    ...init,
    headers: {
      ...init?.headers,
      "Authorization": `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
  });
}

// Alege soldul relevant din lista de balances (preferă closing booked)
export function pickBalance(
  balances: Array<{ balance_type: string; balance_amount: { amount: string } }>,
): number | null {
  const order = ["CLBD", "XPCD", "CLAV", "ITAV", "ITBD"];
  for (const type of order) {
    const found = balances.find((b) => b.balance_type === type);
    if (found) return Number(found.balance_amount.amount);
  }
  return balances.length > 0 ? Number(balances[0].balance_amount.amount) : null;
}
