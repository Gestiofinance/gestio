// Base Supabase simulée en mémoire : implémente le sous-ensemble du query
// builder utilisé par src/lib/import/engine.js.
import { randomUUID } from "node:crypto";

const NOT_NULL = {
  clients: ["contact_name", "organization_id"],
  projects: ["name", "organization_id"],
  tasks: ["title", "organization_id"],
  events: ["title", "event_date", "organization_id"],
  revenues: ["description", "amount", "organization_id"],
  expenses: ["category", "amount", "organization_id"],
  import_jobs: ["organization_id", "module", "file_name"],
};

function getPath(row, col) {
  const m = /^(\w+)->>(\w+)$/.exec(col);
  if (m) {
    const v = row[m[1]]?.[m[2]];
    return v === undefined || v === null ? null : String(v);
  }
  return row[col];
}

class Query {
  constructor(db, table) {
    this.db = db; this.table = table; this.filters = []; this.op = "select";
    this.opts = {}; this._single = false; this._maybe = false; this._range = null; this._limit = null; this._order = null;
  }
  select(cols, opts = {}) { if (this.op === "select") this.opts = opts; this._returning = true; return this; }
  insert(rows) { this.op = "insert"; this.payload = Array.isArray(rows) ? rows : [rows]; return this; }
  update(patch) { this.op = "update"; this.payload = patch; return this; }
  delete(opts = {}) { this.op = "delete"; this.opts = opts; return this; }
  eq(c, v) { this.filters.push((r) => getPath(r, c) === v); return this; }
  gte(c, v) { this.filters.push((r) => r[c] >= v); return this; }
  in(c, vals) { this.filters.push((r) => vals.includes(r[c])); return this; }
  ilike(c, pat) {
    const re = new RegExp("^" + pat.replace(/%/g, ".*") + "$", "i");
    this.filters.push((r) => re.test(r[c] || "")); return this;
  }
  order(c, { ascending = true } = {}) { this._order = { c, ascending }; return this; }
  limit(n) { this._limit = n; return this; }
  range(a, b) { this._range = [a, b]; return this; }
  single() { this._single = true; return this; }
  maybeSingle() { this._maybe = true; return this; }
  rows() { return (this.db.tables[this.table] ||= []); }
  match() { return this.rows().filter((r) => this.filters.every((f) => f(r))); }
  exec() {
    const table = this.rows();
    if (this.op === "insert") {
      const req = NOT_NULL[this.table] || [];
      for (const r of this.payload) {
        const missing = req.find((c) => r[c] === undefined || r[c] === null);
        if (missing) return { data: null, error: { message: `null value in column "${missing}" violates not-null constraint` } };
      }
      const created = this.payload.map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...r }));
      table.push(...created);
      return this._single ? { data: created[0], error: null } : { data: created, error: null };
    }
    if (this.op === "update") {
      const m = this.match(); m.forEach((r) => Object.assign(r, this.payload));
      return { data: m, error: null };
    }
    if (this.op === "delete") {
      const m = this.match();
      this.db.tables[this.table] = table.filter((r) => !m.includes(r));
      return { data: null, error: null, count: m.length };
    }
    let m = this.match();
    if (this._order) {
      const { c, ascending } = this._order;
      m = [...m].sort((a, b) => (a[c] > b[c] ? 1 : -1) * (ascending ? 1 : -1));
    }
    if (this._range) m = m.slice(this._range[0], this._range[1] + 1);
    if (this._limit !== null) m = m.slice(0, this._limit);
    if (this.opts.head) return { data: null, error: null, count: m.length };
    if (this._single) return m.length === 1 ? { data: m[0], error: null } : { data: null, error: { message: "not single" } };
    if (this._maybe) return { data: m[0] || null, error: null };
    return { data: m, error: null, count: m.length };
  }
  then(res, rej) { try { res(this.exec()); } catch (e) { rej(e); } }
}

export function createFakeDb(seed = {}) {
  const db = { tables: structuredClone(seed) };
  db.from = (t) => new Query(db, t);
  return db;
}
