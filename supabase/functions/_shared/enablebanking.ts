// Helper comun Enable Banking: semnare JWT RS256 + fetch autentificat.
// Preluat ca atare din aplicația personală `net worth`, unde rulează în
// producție din iulie 2026.
// Secrets: EB_APP_ID, EB_PRIVATE_KEY_B64 (PEM-ul PKCS#8 encodat base64)

import { importPKCS8, SignJWT } from "npm:jose@5";

export const EB_BASE = "https://api.enablebanking.com";

async function ebJwt(): Promise<string> {
  const pem = atob(Deno.env.get("EB_PRIVATE_KEY_B64")!);
  const key = await importPKCS8(pem, "RS256");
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
