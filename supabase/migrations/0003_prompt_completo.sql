-- =====================================================================
-- Finanças Pessoais — 0003 (execute depois do 0002)
-- Saldo consolidado, tags, bandeira do cartão, faturas pagas item a item,
-- histórico do patrimônio e modo demonstração.
-- =====================================================================

-- Contas: escolher quais somam no saldo consolidado
alter table public.accounts add column if not exists include_in_total boolean not null default true;

-- Cartões: bandeira
alter table public.cards add column if not exists brand text;

-- Lançamentos: tags livres
alter table public.transactions add column if not exists tags text[] not null default '{}';
create index if not exists transactions_tags_idx on public.transactions using gin (tags);

-- Modo demonstração: marca o que foi gerado para poder apagar depois
alter table public.accounts     add column if not exists demo boolean not null default false;
alter table public.cards        add column if not exists demo boolean not null default false;
alter table public.transactions add column if not exists demo boolean not null default false;
alter table public.goals        add column if not exists demo boolean not null default false;
alter table public.recurrences  add column if not exists demo boolean not null default false;

-- A view de saldos passa a trazer include_in_total
drop view if exists public.account_balances;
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

-- Saldo consolidado em uma data (para o gráfico de evolução)
create or replace function public.balance_at(p_date date)
returns numeric language sql stable security invoker set search_path = public as $$
  select coalesce((select sum(initial_balance) from public.accounts where include_in_total and not archived), 0)
       + coalesce((
           select sum(case
             when t.kind = 'receita' and a.id = t.account_id then t.amount
             when t.kind in ('despesa', 'pagamento_fatura') and a.id = t.account_id then -t.amount
             when t.kind = 'transferencia' and a.id = t.account_id then -t.amount
             when t.kind = 'transferencia' and a.id = t.to_account_id then t.amount
             else 0 end)
           from public.transactions t
           join public.accounts a on a.id in (t.account_id, t.to_account_id)
           where t.paid and t.date <= p_date and a.include_in_total and not a.archived), 0);
$$;

-- Fotografia mensal do patrimônio líquido (investimentos e dívidas mudam fora dos lançamentos)
create table if not exists public.net_worth_snapshots (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month      date not null,
  value      numeric(14,2) not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);
alter table public.net_worth_snapshots enable row level security;
drop policy if exists "dono_net_worth_snapshots" on public.net_worth_snapshots;
create policy "dono_net_worth_snapshots" on public.net_worth_snapshots for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
