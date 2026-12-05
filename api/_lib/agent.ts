// Partea comună a celor două adrese ale agentului CFO.
// Fișierele din `api/` care încep cu `_` nu devin adrese publice pe Vercel.

import { createClient } from '@supabase/supabase-js'

export const db = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
)

// Tipuri minime, ca să nu depindem de pachetul de tipuri al Vercel.
export interface Req {
  method?: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}
export interface Res {
  status(code: number): Res
  json(body: unknown): void
  setHeader(name: string, value: string): void
}

// Comparație în timp constant: una obișnuită se oprește la primul caracter
// greșit, iar diferența de timp lasă tokenul să fie ghicit caracter cu caracter.
export function tokenValid(req: Req): boolean {
  const expected = process.env.AGENT_TOKEN ?? ''
  const header = req.headers['authorization']
  const raw = Array.isArray(header) ? header[0] : header ?? ''
  const got = raw.replace(/^Bearer\s+/i, '')
  if (!expected || !got) return false

  const a = Buffer.from(got)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false

  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export function guard(req: Req, res: Res, method: 'GET' | 'POST'): boolean {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== method) {
    res.status(405).json({ error: 'method_not_allowed' })
    return false
  }
  if (!tokenValid(req)) {
    res.status(401).json({ error: 'unauthorized' })
    return false
  }
  return true
}
