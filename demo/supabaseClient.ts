// Client fals, folosit DOAR pentru varianta publicată ca pagină (previzualizare).
// Imită exact bucata din API-ul supabase-js pe care o folosește aplicația, peste
// date ținute în memoria paginii. Nimic nu se salvează: la reîncărcare se revine
// la datele de pornire. Aplicația reală vorbește cu Supabase local — vezi README.

import { seed } from './data'

type Row = Record<string, any>

const db: Record<string, Row[]> = JSON.parse(JSON.stringify(seed))

let counter = 0
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${++counter}`

// ---------------------------------------------------------------- relații

const byId = (table: string, id: any) => db[table]?.find((r) => r.id === id)

function hydrate(table: string, row: Row): Row {
  const out = { ...row }
  switch (table) {
    case 'recipe_ingredients': {
      const ing = byId('ingredients', row.ingredient_id)
      out.ingredients = ing ? { name: ing.name } : null
      break
    }
    case 'production_logs': {
      const ver = byId('recipe_versions', row.recipe_version_id)
      const rec = ver ? byId('recipes', ver.recipe_id) : null
      out.recipe_versions = ver
        ? { id: ver.id, version_number: ver.version_number, recipes: rec ? { name: rec.name } : null }
        : null
      const loc = byId('locations', row.location_id)
      out.locations = loc ? { name: loc.name } : null
      const staff = byId('staff_profiles', row.user_id)
      out.staff_profiles = staff ? { name: staff.name } : null
      break
    }
    case 'stock_levels':
    case 'stock_par_levels': {
      const rec = byId('recipes', row.recipe_id)
      out.recipes = rec ? { name: rec.name } : null
      const loc = byId('locations', row.location_id)
      out.locations = loc ? { name: loc.name } : null
      break
    }
  }
  return out
}

// `stock_levels` e view în schema reală: SUM(quantity) pe rețetă + locație.
function stockLevels(): Row[] {
  const acc = new Map<string, Row>()
  for (const m of db.stock_movements) {
    const key = `${m.recipe_id}|${m.location_id}`
    const cur = acc.get(key) ?? { recipe_id: m.recipe_id, location_id: m.location_id, portions_on_hand: 0 }
    cur.portions_on_hand += Number(m.quantity)
    acc.set(key, cur)
  }
  return [...acc.values()].filter((r) => r.portions_on_hand !== 0)
}

const tableRows = (table: string): Row[] => (table === 'stock_levels' ? stockLevels() : db[table] ?? [])

// ---------------------------------------------------------------- query builder

type Filter = (r: Row) => boolean

class Query implements PromiseLike<{ data: any; error: any }> {
  private filters: Filter[] = []
  private orderBy: { col: string; asc: boolean } | null = null
  private limitTo: number | null = null
  private wantSingle = false

  constructor(private table: string, private pending?: () => { data: any; error: any }) {}

  select(_cols?: string) { return this }

  eq(col: string, val: any) {
    this.filters.push((r) => r[col] === val)
    return this
  }

  not(col: string, op: string, val: any) {
    if (op === 'is' && val === null) this.filters.push((r) => r[col] != null)
    else this.filters.push((r) => r[col] !== val)
    return this
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, asc: opts?.ascending !== false }
    return this
  }

  limit(n: number) { this.limitTo = n; return this }

  single() { this.wantSingle = true; return this }
  maybeSingle() { this.wantSingle = true; return this }

  private run(): { data: any; error: any } {
    if (this.pending) {
      const res = this.pending()
      if (res.error) return res
      let rows = (Array.isArray(res.data) ? res.data : [res.data]).map((r: Row) => hydrate(this.table, r))
      if (this.wantSingle) return { data: rows[0] ?? null, error: null }
      return { data: rows, error: null }
    }

    let rows = tableRows(this.table).filter((r) => this.filters.every((f) => f(r)))
    rows = rows.map((r) => hydrate(this.table, r))

    if (this.orderBy) {
      const { col, asc } = this.orderBy
      rows = [...rows].sort((a, b) => {
        const x = a[col], y = b[col]
        if (x == null && y == null) return 0
        if (x == null) return 1
        if (y == null) return -1
        const cmp = typeof x === 'string' ? x.localeCompare(y) : x < y ? -1 : x > y ? 1 : 0
        return asc ? cmp : -cmp
      })
    }
    if (this.limitTo != null) rows = rows.slice(0, this.limitTo)

    if (this.wantSingle) {
      if (rows.length === 0) return { data: null, error: { message: 'Niciun rând găsit.' } }
      return { data: rows[0], error: null }
    }
    return { data: rows, error: null }
  }

  then<R1 = { data: any; error: any }, R2 = never>(
    onfulfilled?: ((v: { data: any; error: any }) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: any) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected)
  }
}

const DEFAULTS: Record<string, Row> = {
  recipes: { category: null, current_version_id: null },
  recipe_versions: { created_at: null, estimated_portions: null, shelf_life_days: null },
  production_logs: { created_at: null, portions_produced: null, user_id: null },
  haccp_logs: { timestamp: null },
}

function fromTable(table: string) {
  return {
    select: (cols?: string) => new Query(table).select(cols),

    insert(payload: Row | Row[]) {
      const rows = Array.isArray(payload) ? payload : [payload]
      const inserted = rows.map((r) => {
        const row: Row = {
          id: newId(table.slice(0, 3)),
          ...DEFAULTS[table],
          ...r,
        }
        if ('created_at' in row && !row.created_at) row.created_at = new Date().toISOString()
        if (table === 'haccp_logs' && !row.timestamp) row.timestamp = new Date().toISOString()
        if (table === 'production_logs' && !row.user_id) row.user_id = currentUserId
        db[table] = db[table] ?? []
        db[table].push(row)
        return row
      })
      return new Query(table, () => ({ data: Array.isArray(payload) ? inserted : inserted[0], error: null }))
    },

    update(patch: Row) {
      const q = {
        eq(col: string, val: any) {
          for (const r of db[table] ?? []) if (r[col] === val) Object.assign(r, patch)
          return Promise.resolve({ data: null, error: null })
        },
      }
      return q
    },

    upsert(payload: Row, opts?: { onConflict?: string }) {
      const keys = (opts?.onConflict ?? 'id').split(',').map((k) => k.trim())
      db[table] = db[table] ?? []
      const existing = db[table].find((r) => keys.every((k) => r[k] === payload[k]))
      if (existing) Object.assign(existing, payload)
      else db[table].push({ id: newId(table.slice(0, 3)), ...payload })
      return Promise.resolve({ data: null, error: null })
    },
  }
}

// ---------------------------------------------------------------- auth

let currentUserId: string | null = null
const listeners: ((event: string, session: any) => void)[] = []

const sessionFor = (id: string | null) => (id ? { user: { id } } : null)

function emit() {
  for (const cb of listeners) cb(currentUserId ? 'SIGNED_IN' : 'SIGNED_OUT', sessionFor(currentUserId))
}

const auth = {
  async getSession() { return { data: { session: sessionFor(currentUserId) }, error: null } },
  async getUser() { return { data: { user: currentUserId ? { id: currentUserId } : null }, error: null } },
  onAuthStateChange(cb: (event: string, session: any) => void) {
    listeners.push(cb)
    return { data: { subscription: { unsubscribe: () => { const i = listeners.indexOf(cb); if (i >= 0) listeners.splice(i, 1) } } } }
  },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    const p = db.staff_profiles.find((s) => s.auth_email === email && s.pin_code === password)
    if (!p) return { data: { session: null }, error: { message: 'PIN necunoscut.' } }
    currentUserId = p.id
    emit()
    return { data: { session: sessionFor(currentUserId) }, error: null }
  },
  async signOut() { currentUserId = null; emit(); return { error: null } },
}

// ---------------------------------------------------------------- rpc

async function rpc(name: string, params: Row) {
  switch (name) {
    case 'get_login_email_by_pin': {
      const p = db.staff_profiles.find((s) => s.pin_code === params.pin)
      return { data: p ? p.auth_email : null, error: null }
    }

    case 'finalize_production_portions': {
      const log = byId('production_logs', params.p_log_id)
      if (!log) return { data: null, error: { message: 'Logul nu există.' } }
      log.portions_produced = params.p_portions
      const ver = byId('recipe_versions', log.recipe_version_id)
      const existing = db.stock_movements.find(
        (m) => m.movement_type === 'productie' && m.production_log_id === log.id,
      )
      if (existing) existing.quantity = params.p_portions
      else
        db.stock_movements.push({
          id: newId('sm'), recipe_id: ver?.recipe_id, location_id: log.location_id,
          quantity: params.p_portions, movement_type: 'productie',
          production_log_id: log.id, notes: null, created_at: new Date().toISOString(),
        })
      return { data: null, error: null }
    }

    case 'transfer_semipreparat': {
      const centru = db.locations.find((l) => l.is_production_center)
      const levels = stockLevels()
      const atCentru = levels.find(
        (l) => l.recipe_id === params.p_recipe_id && l.location_id === centru?.id,
      )
      if (!atCentru || atCentru.portions_on_hand < params.p_portions)
        return { data: null, error: { message: 'Stoc insuficient la centrul de producție.' } }
      const now = new Date().toISOString()
      db.stock_movements.push(
        { id: newId('sm'), recipe_id: params.p_recipe_id, location_id: centru!.id, quantity: -params.p_portions, movement_type: 'transfer_out', production_log_id: null, notes: params.p_notes ?? null, created_at: now },
        { id: newId('sm'), recipe_id: params.p_recipe_id, location_id: params.p_destination_location_id, quantity: params.p_portions, movement_type: 'transfer_in', production_log_id: null, notes: params.p_notes ?? null, created_at: now },
      )
      return { data: null, error: null }
    }

    default:
      return { data: null, error: { message: `RPC necunoscut în demo: ${name}` } }
  }
}

export const supabase = { from: fromTable, auth, rpc } as any
