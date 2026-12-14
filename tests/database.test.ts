import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

// Roda as migrações num Postgres de verdade (em memória) e confere regras e segurança.
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
let db: PGlite;

async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;`);
  const dir = "supabase/migrations/";
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) await db.exec(readFileSync(dir + f, "utf8"));
  await db.exec(`insert into auth.users values ('${A}','a@x'),('${B}','b@x');
    grant all on all tables in schema public to authenticated; grant usage on schema auth to authenticated;
    grant execute on all functions in schema auth, public to authenticated;`);
}, 60000);

describe("banco de dados", () => {
  it("novo usuário ganha categorias com ícone e a Carteira", async () => {
    const cats = await as<{ n: number }>(A, "select count(*)::int n from categories where icon is not null");
    expect(cats[0].n).toBe(17);
    expect((await as<{ name: string }>(A, "select name from accounts"))[0].name).toBe("Carteira");
  });

  it("saldo, transferência e pagamento de fatura", async () => {
    const [{ id: nu }] = await as<{ id: string }>(A, "insert into accounts(name, initial_balance) values('Nu', 1000) returning id");
    const [{ id: cart }] = await as<{ id: string }>(A, "select id from accounts where name = 'Carteira'");
    const [{ id: card }] = await as<{ id: string }>(A, "insert into cards(name, credit_limit, closing_day, due_day) values('C', 5000, 3, 10) returning id");
    await as(A, `insert into transactions(description, amount, kind, date, account_id) values('Sal', 5000, 'receita', '2026-12-05', $1), ('Merc', 200, 'despesa', '2026-12-02', $1)`, [nu]);
    await as(A, `insert into transactions(description, amount, kind, date, account_id, paid) values('Pend', 99, 'despesa', '2026-12-20', $1, false)`, [nu]);
    await as(A, `insert into transactions(description, amount, kind, date, account_id, to_account_id) values('T', 300, 'transferencia', '2026-12-06', $1, $2)`, [nu, cart]);
    await as(A, `insert into transactions(description, amount, kind, date, card_id, invoice_month) values('Loja', 300, 'despesa', '2026-12-01', $1, '2026-12-01'), ('Estorno', 120, 'receita', '2026-12-02', $1, '2026-12-01')`, [card]);
    await as(A, `insert into transactions(description, amount, kind, date, account_id, card_id, invoice_month) values('Pgto', 180, 'pagamento_fatura', '2026-12-10', $1, $2, '2026-12-01')`, [nu, card]);

    const bal = await as<{ name: string; balance: number }>(A, "select name, balance::float from account_balances order by name");
    expect(bal).toEqual([{ name: "Carteira", balance: 300 }, { name: "Nu", balance: 1000 + 5000 - 200 - 300 - 180 }]);
    expect(await as(A, "select total::float, paid::float from card_invoices")).toEqual([{ total: 180, paid: 180 }]);
    expect((await as<{ used: number }>(A, "select used::float from card_usage"))[0].used).toBe(0);
    expect(await as(A, "select receitas::float, despesas::float from monthly_summary")).toEqual([{ receitas: 5000, despesas: 200 + 99 + 180 }]);
    expect((await as<{ b: number }>(A, "select balance_at('2026-12-31')::float b"))[0].b).toBe(5320 + 300); // Nu + Carteira (transferência entre elas se anula)
  });

  it("um usuário não vê nem usa dados de outro", async () => {
    expect((await as<{ n: number }>(B, "select count(*)::int n from transactions"))[0].n).toBe(0);
    const [{ id: accA }] = await as<{ id: string }>(A, "select id from accounts where name = 'Nu'");
    await expect(as(B, "insert into transactions(description, amount, kind, account_id) values('x', 1, 'despesa', $1)", [accA])).rejects.toThrow(/Conta inválida/);
    const [{ id: catA }] = await as<{ id: string }>(A, "select id from categories limit 1");
    const [{ id: accB }] = await as<{ id: string }>(B, "select id from accounts limit 1");
    await expect(as(B, "insert into transactions(description, amount, kind, account_id, category_id) values('x', 1, 'despesa', $1, $2)", [accB, catA])).rejects.toThrow(/Categoria inválida/);
  });

  it("não importa o mesmo lançamento duas vezes", async () => {
    const [{ id }] = await as<{ id: string }>(A, "select id from accounts where name = 'Nu'");
    await as(A, "insert into transactions(description, amount, kind, account_id, external_id) values('x', 1, 'despesa', $1, 'ofx:1')", [id]);
    await expect(as(A, "insert into transactions(description, amount, kind, account_id, external_id) values('x', 1, 'despesa', $1, 'ofx:1')", [id])).rejects.toThrow();
  });

  it("busca por tag e lixeira privada", async () => {
    const [{ id }] = await as<{ id: string }>(A, "select id from accounts where name = 'Nu'");
    await as(A, "insert into transactions(description, amount, kind, account_id, tags) values('Hotel', 500, 'despesa', $1, '{viagem,ir}')", [id]);
    expect(await as(A, "select description from transactions where tags @> '{viagem}'")).toEqual([{ description: "Hotel" }]);
    await as(A, `insert into trash(label, payload) values('x', '{"rows":[]}')`);
    expect((await as<{ n: number }>(B, "select count(*)::int n from trash"))[0].n).toBe(0);
  });
  it("agenda de vencimentos: só com o link certo e só do dono", async () => {
    const tok = "33333333-3333-4333-8333-333333333333";
    const [{ id }] = await as<{ id: string }>(A, "select id from accounts where name = 'Nu'");
    await as(A, "insert into transactions(description, amount, kind, account_id, paid, date) values('Aluguel', 1500, 'despesa', $1, false, (now() at time zone 'America/Sao_Paulo')::date + 3)", [id]);
    const [{ id: idB }] = await as<{ id: string }>(B, "select id from accounts limit 1");
    await as(B, "insert into transactions(description, amount, kind, account_id, paid, date) values('Segredo B', 10, 'despesa', $1, false, (now() at time zone 'America/Sao_Paulo')::date + 1)", [idB]);
    await as(A, "insert into user_settings(alert_days, calendar_token) values (2, $1)", [tok]);

    await db.exec("set role anon");
    try {
      const ok = (await db.query<{ f: { days: number; items: { title: string; kind: string }[] } }>("select agenda_feed($1) f", [tok])).rows[0].f;
      expect(ok.days).toBe(2);
      const titles = ok.items.map((i) => i.title);
      expect(titles).toContain("Aluguel");
      expect(titles).not.toContain("Segredo B");
      expect((await db.query<{ f: unknown }>("select agenda_feed($1) f", ["44444444-4444-4444-8444-444444444444"])).rows[0].f).toBeNull();
      await expect(db.query("select * from transactions")).rejects.toThrow();
    } finally {
      await db.exec("reset role");
    }
  });
});
