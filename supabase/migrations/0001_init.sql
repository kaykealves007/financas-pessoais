-- =====================================================================
-- Finanças Pessoais — schema inicial
-- Cole tudo no SQL Editor do Supabase e execute uma única vez.
-- =====================================================================

create type account_type    as enum ('corrente','poupanca','carteira','investimento','outro');
create type tx_kind         as enum ('receita','despesa','transferencia','pagamento_fatura');
create type recurrence_freq as enum ('semanal','mensal','anual');
create type investment_type as enum ('renda_fixa','tesouro','acoes','fii','cripto','previdencia','outro');

-- Contas (corrente, poupança, carteira...) ------------------------------
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name            text not null,
  type            account_type not null default 'corrente',
  initial_balance numeric(14,2) not null default 0,
  color           text not null default '#059669',
  archived        boolean not null default false,
  created_at      timestamptz not null default now()
);

-- Cartões de crédito ----------------------------------------------------
create table public.cards (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null,
  credit_limit   numeric(14,2) not null default 0,
  closing_day    int not null check (closing_day between 1 and 31),
  due_day        int not null check (due_day between 1 and 31),
  pay_account_id uuid references public.accounts(id) on delete set null,
  color          text not null default '#7c3aed',
  archived       boolean not null default false,
  created_at     timestamptz not null default now()
);

-- Categorias ------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  kind       tx_kind not null check (kind in ('receita','despesa')),
  color      text not null default '#64748b',
  created_at timestamptz not null default now(),
  unique (user_id, name, kind)
);

-- Recorrências (salário, aluguel, assinaturas...) -----------------------
create table public.recurrences (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description     text not null,
  amount          numeric(14,2) not null check (amount > 0),
  kind            tx_kind not null check (kind in ('receita','despesa')),
  category_id     uuid references public.categories(id) on delete set null,
  account_id      uuid references public.accounts(id) on delete cascade,
  card_id         uuid references public.cards(id) on delete cascade,
  frequency       recurrence_freq not null default 'mensal',
  day             int not null default 1 check (day between 1 and 31),
  start_date      date not null default current_date,
  end_date        date,
  active          boolean not null default true,
  generated_until date,
  created_at      timestamptz not null default now(),
  check (account_id is not null or card_id is not null)
);

-- Lançamentos -----------------------------------------------------------
create table public.transactions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description        text not null,
  amount             numeric(14,2) not null check (amount > 0),
  kind               tx_kind not null,
  date               date not null default current_date,
  account_id         uuid references public.accounts(id) on delete cascade,
  to_account_id      uuid references public.accounts(id) on delete cascade,
  card_id            uuid references public.cards(id) on delete cascade,
  invoice_month      date,              -- 1º dia do mês de vencimento da fatura
  category_id        uuid references public.categories(id) on delete set null,
  paid               boolean not null default true,
  installment_group  uuid,
  installment_number int,
  installment_total  int,
  recurrence_id      uuid references public.recurrences(id) on delete set null,
  notes              text,
  created_at         timestamptz not null default now(),
  constraint tx_source   check (account_id is not null or card_id is not null),
  constraint tx_transfer check (kind <> 'transferencia'
    or (account_id is not null and to_account_id is not null and account_id <> to_account_id)),
  constraint tx_invoice_payment check (kind <> 'pagamento_fatura'
    or (account_id is not null and card_id is not null and invoice_month is not null)),
  constraint tx_recurrence_unique unique (recurrence_id, date)
);
create index transactions_user_date_idx   on public.transactions (user_id, date);
create index transactions_card_invoice_idx on public.transactions (card_id, invoice_month);
create index transactions_group_idx        on public.transactions (installment_group);

-- Orçamento mensal por categoria ----------------------------------------
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  amount      numeric(14,2) not null check (amount > 0),
  unique (user_id, category_id)
);

-- Metas -----------------------------------------------------------------
create table public.goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null,
  target_amount  numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0,
  deadline       date,
  color          text not null default '#0ea5e9',
  created_at     timestamptz not null default now()
);

-- Investimentos ---------------------------------------------------------
create table public.investments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name            text not null,
  type            investment_type not null default 'renda_fixa',
  institution     text,
  invested_amount numeric(14,2) not null default 0,
  current_value   numeric(14,2) not null default 0,
  updated_at      timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

-- Dívidas / financiamentos / empréstimos --------------------------------
create table public.debts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name               text not null,
  creditor           text,
  installment_amount numeric(14,2) not null check (installment_amount > 0),
  total_installments int not null check (total_installments > 0),
  paid_installments  int not null default 0 check (paid_installments >= 0),
  interest_rate      numeric(7,4),      -- % ao mês
  first_due_date     date,
  created_at         timestamptz not null default now()
);

-- Segurança: cada usuário só enxerga as próprias linhas -----------------
do $$
declare t text;
begin
  foreach t in array array['accounts','cards','categories','recurrences','transactions',
                           'budgets','goals','investments','debts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dono_%1$s" on public.%1$I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Views (respeitam o RLS com security_invoker) --------------------------
create view public.account_balances with (security_invoker = true) as
select a.*,
       a.initial_balance + coalesce(sum(
         case
           when t.kind = 'receita'          and t.account_id    = a.id then  t.amount
           when t.kind = 'despesa'          and t.account_id    = a.id then -t.amount
           when t.kind = 'transferencia'    and t.account_id    = a.id then -t.amount
           when t.kind = 'transferencia'    and t.to_account_id = a.id then  t.amount
           when t.kind = 'pagamento_fatura' and t.account_id    = a.id then -t.amount
           else 0
         end), 0) as balance
from public.accounts a
left join public.transactions t
  on (t.account_id = a.id or t.to_account_id = a.id) and t.paid
group by a.id;

create view public.card_usage with (security_invoker = true) as
select c.id as card_id,
       coalesce(sum(t.amount) filter (where t.kind = 'despesa'), 0)
     - coalesce(sum(t.amount) filter (where t.kind = 'pagamento_fatura'), 0) as used
from public.cards c
left join public.transactions t on t.card_id = c.id
group by c.id;

create view public.card_invoices with (security_invoker = true) as
select card_id, invoice_month,
       coalesce(sum(amount) filter (where kind = 'despesa'), 0)          as total,
       coalesce(sum(amount) filter (where kind = 'pagamento_fatura'), 0) as paid
from public.transactions
where card_id is not null and invoice_month is not null
group by card_id, invoice_month;

create view public.monthly_summary with (security_invoker = true) as
select date_trunc('month', date)::date as month,
       coalesce(sum(amount) filter (where kind = 'receita'), 0) as receitas,
       coalesce(sum(amount) filter (where kind = 'despesa'), 0) as despesas
from public.transactions
group by 1;

-- Dados iniciais para cada novo usuário ---------------------------------
create or replace function public.seed_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.categories (user_id, name, kind, color) values
    (new.id, 'Salário',          'receita', '#059669'),
    (new.id, 'Freelance',        'receita', '#0d9488'),
    (new.id, 'Rendimentos',      'receita', '#0891b2'),
    (new.id, 'Outras receitas',  'receita', '#64748b'),
    (new.id, 'Moradia',          'despesa', '#7c3aed'),
    (new.id, 'Alimentação',      'despesa', '#ea580c'),
    (new.id, 'Mercado',          'despesa', '#f59e0b'),
    (new.id, 'Transporte',       'despesa', '#2563eb'),
    (new.id, 'Saúde',            'despesa', '#dc2626'),
    (new.id, 'Educação',         'despesa', '#4f46e5'),
    (new.id, 'Lazer',            'despesa', '#db2777'),
    (new.id, 'Assinaturas',      'despesa', '#9333ea'),
    (new.id, 'Compras',          'despesa', '#0ea5e9'),
    (new.id, 'Contas da casa',   'despesa', '#14b8a6'),
    (new.id, 'Dívidas',          'despesa', '#b91c1c'),
    (new.id, 'Impostos e taxas', 'despesa', '#78716c'),
    (new.id, 'Outras despesas',  'despesa', '#64748b');
  insert into public.accounts (user_id, name, type) values (new.id, 'Carteira', 'carteira');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.seed_new_user();
