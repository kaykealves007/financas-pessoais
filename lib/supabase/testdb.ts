/**
 * Banco de teste EM MEMÓRIA, compatível com a parte do supabase-js que o app usa.
 * Serve só para os testes de ponta a ponta (Playwright) rodarem sem um Supabase no ar.
 *
 * Só liga com E2E_MOCK=1 e nunca na Vercel. Em produção, o app usa o Supabase de verdade.
 * As regras que vivem no banco real (RLS, gatilhos, views) estão reproduzidas aqui de forma
 * simplificada; elas são testadas de verdade em tests/database.test.ts.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

export const E2E_MODE = process.env.E2E_MOCK === "1" && !process.env.VERCEL;

type Row = Record<string, any>;
type Store = Record<string, Row[]>;

export const TEST_USER = { id: "00000000-0000-4000-8000-000000000001", email: "teste@exemplo.com", user_metadata: { name: "Teste" } };
const U = TEST_USER.id;
const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

const CATS: [string, string, string, string][] = [
  ["Salário", "receita", "#059669", "briefcase"], ["Freelance", "receita", "#0d9488", "laptop"],
  ["Rendimentos", "receita", "#0891b2", "trending-up"], ["Outras receitas", "receita", "#64748b", "plus"],
  ["Moradia", "despesa", "#7c3aed", "home"], ["Alimentação", "despesa", "#ea580c", "utensils"],
  ["Mercado", "despesa", "#f59e0b", "shopping-cart"], ["Transporte", "despesa", "#2563eb", "car"],
  ["Saúde", "despesa", "#dc2626", "heart-pulse"], ["Educação", "despesa", "#4f46e5", "graduation-cap"],
  ["Lazer", "despesa", "#db2777", "party-popper"], ["Assinaturas", "despesa", "#9333ea", "repeat"],
  ["Compras", "despesa", "#0ea5e9", "shopping-bag"], ["Contas da casa", "despesa", "#14b8a6", "plug"],
  ["Dívidas", "despesa", "#b91c1c", "landmark"], ["Impostos e taxas", "despesa", "#78716c", "receipt"],
  ["Outras despesas", "despesa", "#64748b", "ellipsis"],
];

const DEFAULTS: Record<string, () => Row> = {
  accounts: () => ({ type: "corrente", initial_balance: 0, color: "#059669", archived: false, include_in_total: true, demo: false, icon: null }),
  cards: () => ({ credit_limit: 0, color: "#0e1116", archived: false, demo: false, brand: null, pay_account_id: null }),
  categories: () => ({ color: "#64748b", icon: null }),
  transactions: () => ({
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()),
    paid: true, account_id: null, to_account_id: null, card_id: null, invoice_month: null, category_id: null,
    installment_group: null, installment_number: null, installment_total: null, recurrence_id: null,
    notes: null, external_id: null, tags: [], demo: false,
  }),
  recurrences: () => ({ frequency: "mensal", day: 1, active: true, end_date: null, generated_until: null, demo: false, card_id: null, account_id: null, category_id: null }),
  goals: () => ({ current_amount: 0, deadline: null, color: "#0ea5e9", account_id: null, demo: false }),
  investments: () => ({ type: "renda_fixa", institution: null, invested_amount: 0, current_value: 0, ticker: null, quantity: null, price_updated_at: null, updated_at: now() }),
  debts: () => ({ creditor: null, paid_installments: 0, interest_rate: null, first_due_date: null }),
};

function seed(): Store {
  return {
    accounts: [{ ...DEFAULTS.accounts(), id: uuid(), user_id: U, name: "Carteira", type: "carteira", icon: "wallet", created_at: now() }],
    categories: CATS.map(([name, kind, color, icon]) => ({ id: uuid(), user_id: U, name, kind, color, icon, created_at: now() })),
    cards: [], transactions: [], recurrences: [], budgets: [], goals: [], investments: [], debts: [],
    category_rules: [], user_settings: [], net_worth_snapshots: [], trash: [],
  };
}

function db(): Store {
  const g = globalThis as any;
  if (!g.__financasTestDB) g.__financasTestDB = seed();
  return g.__financasTestDB;
}

/** Zera o banco de teste (usado pelos testes antes de começar) */
export function resetTestDB() {
  (globalThis as any).__financasTestDB = seed();
}

const n = (v: any) => Number(v ?? 0);

function balanceOf(a: Row, upTo?: string) {
  return n(a.initial_balance) + db().transactions.filter((t) => t.paid && (!upTo || t.date <= upTo)).reduce((s, t) => {
    if (t.kind === "receita" && t.account_id === a.id) return s + n(t.amount);
    if ((t.kind === "despesa" || t.kind === "pagamento_fatura") && t.account_id === a.id) return s - n(t.amount);
    if (t.kind === "transferencia" && t.account_id === a.id) return s - n(t.amount);
    if (t.kind === "transferencia" && t.to_account_id === a.id) return s + n(t.amount);
    return s;
  }, 0);
}

/** As views do banco real, calculadas na hora */
function rowsOf(table: string): Row[] {
  const s = db();
  const tx = s.transactions;
  if (table === "account_balances") return s.accounts.map((a) => ({ ...a, balance: balanceOf(a) }));
  if (table === "card_usage")
    return s.cards.map((c) => {
      const mine = tx.filter((t) => t.card_id === c.id);
      const sum = (k: string) => mine.filter((t) => t.kind === k).reduce((x, t) => x + n(t.amount), 0);
      return { card_id: c.id, used: sum("despesa") - sum("receita") - sum("pagamento_fatura") };
    });
  if (table === "card_invoices") {
    const m = new Map<string, Row>();
    for (const t of tx) {
      if (!t.card_id || !t.invoice_month) continue;
      const k = t.card_id + t.invoice_month;
      const r = m.get(k) ?? { card_id: t.card_id, invoice_month: t.invoice_month, total: 0, paid: 0 };
      if (t.kind === "despesa") r.total += n(t.amount);
      if (t.kind === "receita") r.total -= n(t.amount);
      if (t.kind === "pagamento_fatura") r.paid += n(t.amount);
      m.set(k, r);
    }
    return [...m.values()];
  }
  if (table === "monthly_summary") {
    const m = new Map<string, Row>();
    for (const t of tx) {
      const k = t.date.slice(0, 8) + "01";
      const r = m.get(k) ?? { month: k, receitas: 0, despesas: 0 };
      if (t.kind === "receita" && !t.card_id) r.receitas += n(t.amount);
      if (t.kind === "despesa") r.despesas += n(t.amount);
      if (t.kind === "receita" && t.card_id) r.despesas -= n(t.amount);
      m.set(k, r);
    }
    return [...m.values()];
  }
  if (!s[table]) s[table] = [];
  return s[table];
}

type Pred = (r: Row) => boolean;

function cmp(a: any, b: any) {
  if (typeof a === "number" || typeof b === "number") return n(a) - n(b);
  return String(a ?? "").localeCompare(String(b ?? ""));
}

/** Condições no formato do PostgREST: "col.op.valor" */
function cond(expr: string): Pred {
  const [col, op, ...rest] = expr.split(".");
  const raw = rest.join(".");
  const val = raw === "null" ? null : raw === "true" ? true : raw === "false" ? false : raw;
  switch (op) {
    case "eq": return (r) => String(r[col]) === String(val);
    case "is": return (r) => (val === null ? r[col] == null : r[col] === val);
    case "lt": return (r) => r[col] != null && cmp(r[col], val) < 0;
    case "gt": return (r) => r[col] != null && cmp(r[col], val) > 0;
    case "ilike": {
      const needle = String(val).replace(/\*/g, "").toLowerCase();
      return (r) => String(r[col] ?? "").toLowerCase().includes(needle);
    }
    case "cs": {
      const items = String(val).replace(/[{}]/g, "").split(",").filter(Boolean);
      return (r) => Array.isArray(r[col]) && items.every((i) => r[col].includes(i));
    }
    default: return () => true;
  }
}

function splitTop(s: string) {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "{" || ch === "(") depth++;
    if (ch === "}" || ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

class Query {
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload: Row[] | Row | null = null;
  private opts: any = {};
  private preds: Pred[] = [];
  private sorts: [string, boolean][] = [];
  private lim = Infinity;
  private from = 0;
  private one: "" | "single" | "maybe" = "";
  private cols = "*";
  private head = false;
  private countMode = false;
  private returning = false;

  constructor(private table: string) {}

  select(cols = "*", o?: { count?: string; head?: boolean }) {
    if (this.op !== "select") { this.returning = true; return this; }
    this.cols = cols;
    if (o?.count) this.countMode = true;
    if (o?.head) this.head = true;
    return this;
  }
  insert(p: Row[] | Row) { this.op = "insert"; this.payload = p; return this; }
  upsert(p: Row[] | Row, o?: any) { this.op = "upsert"; this.payload = p; this.opts = o ?? {}; return this; }
  update(p: Row) { this.op = "update"; this.payload = p; return this; }
  delete() { this.op = "delete"; return this; }

  eq(c: string, v: any) { this.preds.push((r) => r[c] === v || String(r[c]) === String(v)); return this; }
  neq(c: string, v: any) { this.preds.push((r) => r[c] !== v); return this; }
  gt(c: string, v: any) { this.preds.push((r) => r[c] != null && cmp(r[c], v) > 0); return this; }
  gte(c: string, v: any) { this.preds.push((r) => r[c] != null && cmp(r[c], v) >= 0); return this; }
  lt(c: string, v: any) { this.preds.push((r) => r[c] != null && cmp(r[c], v) < 0); return this; }
  lte(c: string, v: any) { this.preds.push((r) => r[c] != null && cmp(r[c], v) <= 0); return this; }
  in(c: string, v: any[]) { this.preds.push((r) => v.map(String).includes(String(r[c]))); return this; }
  is(c: string, v: any) { this.preds.push((r) => (v === null ? r[c] == null : r[c] === v)); return this; }
  not(c: string, op: string, v: any) { const p = cond(`${c}.${op}.${v === null ? "null" : v}`); this.preds.push((r) => !p(r)); return this; }
  ilike(c: string, v: string) { this.preds.push(cond(`${c}.ilike.${v.replace(/%/g, "*")}`)); return this; }
  or(expr: string) { const ps = splitTop(expr).map(cond); this.preds.push((r) => ps.some((p) => p(r))); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.sorts.push([c, o?.ascending !== false]); return this; }
  limit(k: number) { this.lim = k; return this; }
  range(a: number, b: number) { this.from = a; this.lim = b - a + 1; return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }

  private withDefaults(r: Row): Row {
    return { ...(DEFAULTS[this.table]?.() ?? {}), id: uuid(), user_id: U, created_at: now(), ...r };
  }

  private run(): { data: any; count?: number; error: null | { message: string } } {
    const all = rowsOf(this.table);
    const match = () => all.filter((r) => this.preds.every((p) => p(r)));

    if (this.op === "insert" || this.op === "upsert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload!]).map((r) => r!);
      const out: Row[] = [];
      for (const r of list) {
        const keys: string[] = this.op === "upsert" ? String(this.opts.onConflict ?? "id").split(",") : [];
        const full = this.withDefaults(r);
        const existing = keys.length ? all.find((x) => keys.every((k) => String(x[k]) === String(full[k]))) : undefined;
        if (existing) {
          if (!this.opts.ignoreDuplicates) Object.assign(existing, r);
          out.push(existing);
        } else {
          if (this.table === "transactions" && full.external_id && all.some((x) => x.external_id === full.external_id))
            return { data: null, error: { message: "duplicate key value violates unique constraint" } };
          all.push(full);
          out.push(full);
        }
      }
      return { data: this.returning ? (this.one ? out[0] : out) : null, error: null };
    }
    if (this.op === "update") {
      const rows = match();
      for (const r of rows) Object.assign(r, this.payload);
      return { data: this.returning ? rows : null, error: null };
    }
    if (this.op === "delete") {
      const gone = new Set(match());
      const keep = all.filter((r) => !gone.has(r));
      all.length = 0;
      all.push(...keep);
      if (this.table === "accounts" || this.table === "cards") {
        const ids = new Set([...gone].map((r) => r.id));
        const tx = db().transactions;
        const left = tx.filter((t) => !ids.has(t.account_id) && !ids.has(t.card_id) && !ids.has(t.to_account_id));
        tx.length = 0;
        tx.push(...left);
      }
      return { data: null, error: null };
    }

    let rows = match().map((r) => ({ ...r }));
    for (const [c, asc] of [...this.sorts].reverse()) rows.sort((a, b) => cmp(a[c], b[c]) * (asc ? 1 : -1));
    const count = rows.length;
    rows = rows.slice(this.from, this.from + this.lim);
    if (this.cols.includes("cards(")) for (const r of rows) r.cards = db().cards.find((c) => c.id === r.card_id) ?? null;
    if (this.head) return { data: null, count, error: null };
    if (this.one === "single" && !rows[0]) return { data: null, error: { message: "Nenhuma linha encontrada" } };
    return { data: this.one ? rows[0] ?? null : rows, count: this.countMode ? count : undefined, error: null };
  }

  then<T>(res: (v: any) => T, rej?: (e: any) => T) {
    try {
      return Promise.resolve(this.run()).then(res, rej);
    } catch (e) {
      return Promise.reject(e).then(res, rej);
    }
  }
}

/** Cliente de teste. `session` lê/grava o cookie de login do teste. */
export function createTestClient(session: { logged: boolean; set: (on: boolean) => void }) {
  const userOrNull = () => (session.logged ? TEST_USER : null);
  return {
    from: (t: string) => new Query(t),
    rpc: async (name: string, args: any) => {
      if (name === "agenda_feed") {
        // Versão simplificada da função do banco: só contas pendentes fora do cartão
        const st = db().user_settings.find((x) => x.calendar_token && x.calendar_token === args.p_token);
        if (!st) return { data: null, error: null };
        const items = db().transactions
          .filter((x) => !x.paid && !x.card_id && (x.kind === "despesa" || x.kind === "receita"))
          .map((x) => ({ uid: `tx-${x.id}`, title: x.description, due: x.date, amount: x.amount, kind: x.kind, url: `/lancamentos/${x.id}` }))
          .sort((a, b) => String(a.due).localeCompare(String(b.due)));
        return { data: { days: st.alert_days ?? 3, items }, error: null };
      }
      if (name !== "balance_at") return { data: null, error: { message: "rpc desconhecida" } };
      const total = db().accounts.filter((a) => a.include_in_total && !a.archived).reduce((s, a) => s + balanceOf(a, args.p_date), 0);
      return { data: total, error: null };
    },
    auth: {
      getUser: async () => ({ data: { user: userOrNull() }, error: null }),
      signInWithPassword: async ({ password }: { email: string; password: string }) => {
        if (!password || password.length < 6) return { data: { session: null }, error: { message: "Credenciais inválidas" } };
        session.set(true);
        return { data: { session: {} }, error: null };
      },
      signUp: async () => { session.set(true); return { data: { session: {} }, error: null }; },
      signOut: async () => { session.set(false); return { error: null }; },
      exchangeCodeForSession: async () => ({ error: null }),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: "aal1", nextLevel: "aal1" }, error: null }),
        listFactors: async () => ({ data: { all: [], totp: [] }, error: null }),
        enroll: async () => ({ data: null, error: { message: "Verificação em 2 etapas indisponível no modo de teste." } }),
        challengeAndVerify: async () => ({ error: { message: "indisponível" } }),
        unenroll: async () => ({ error: null }),
      },
    },
  };
}
