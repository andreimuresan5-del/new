// Autentificarea agentului CFO: un singur token lung, ținut ca secret
// (AGENT_TOKEN) și configurat identic în sarcina care pornește agentul.
//
// Comparația e în timp constant: o comparație obișnuită se oprește la primul
// caracter greșit, iar diferența de timp lasă tokenul să fie ghicit caracter cu
// caracter. Node are `timingSafeEqual`; aici îl scriem, ca să nu depindem de el.

export function tokenValid(req: Request): boolean {
  const expected = Deno.env.get("AGENT_TOKEN") ?? "";
  const got = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || !got) return false;

  const a = new TextEncoder().encode(got);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;

  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
