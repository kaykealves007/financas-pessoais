-- =====================================================================
-- Finanças Pessoais — 0004 (execute depois do 0003)
-- Estorno/crédito no cartão, ícones em contas e categorias,
-- lixeira para desfazer exclusões.
-- =====================================================================

-- Ícones (nomes do conjunto Lucide)
alter table public.accounts   add column if not exists icon text;
alter table public.categories add column if not exists icon text;

update public.categories set icon = m.icon
from (values
  ('Salário','briefcase'), ('Freelance','laptop'), ('Rendimentos','trending-up'), ('Outras receitas','plus'),
  ('Moradia','home'), ('Alimentação','utensils'), ('Mercado','shopping-cart'), ('Transporte','car'),
  ('Saúde','heart-pulse'), ('Educação','graduation-cap'), ('Lazer','party-popper'), ('Assinaturas','repeat'),
  ('Compras','shopping-bag'), ('Contas da casa','plug'), ('Dívidas','landmark'), ('Impostos e taxas','receipt'),
  ('Outras despesas','ellipsis')
) as m(name, icon)
where categories.name = m.name and categories.icon is null;

-- Novos usuários já recebem as categorias com ícone
create or replace function public.seed_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.categories (user_id, name, kind, color, icon) values
    (new.id, 'Salário',          'receita', '#059669', 'briefcase'),
    (new.id, 'Freelance',        'receita', '#0d9488', 'laptop'),
    (new.id, 'Rendimentos',      'receita', '#0891b2', 'trending-up'),
    (new.id, 'Outras receitas',  'receita', '#64748b', 'plus'),
    (new.id, 'Moradia',          'despesa', '#7c3aed', 'home'),
    (new.id, 'Alimentação',      'despesa', '#ea580c', 'utensils'),
    (new.id, 'Mercado',          'despesa', '#f59e0b', 'shopping-cart'),
    (new.id, 'Transporte',       'despesa', '#2563eb', 'car'),
    (new.id, 'Saúde',            'despesa', '#dc2626', 'heart-pulse'),
    (new.id, 'Educação',         'despesa', '#4f46e5', 'graduation-cap'),
    (new.id, 'Lazer',            'despesa', '#db2777', 'party-popper'),
    (new.id, 'Assinaturas',      'despesa', '#9333ea', 'repeat'),
    (new.id, 'Compras',          'despesa', '#0ea5e9', 'shopping-bag'),
    (new.id, 'Contas da casa',   'despesa', '#14b8a6', 'plug'),
    (new.id, 'Dívidas',          'despesa', '#b91c1c', 'landmark'),
    (new.id, 'Impostos e taxas', 'despesa', '#78716c', 'receipt'),
    (new.id, 'Outras despesas',  'despesa', '#64748b', 'ellipsis');
  insert into public.accounts (user_id, name, type, icon) values (new.id, 'Carteira', 'carteira', 'wallet');
  return new;
end $$;

-- Estorno/crédito no cartão = lançamento "receita" com card_id.
-- Ele abate a fatura e o limite usado, e reduz as despesas do mês (não conta como receita).
create or replace view public.card_usage with (security_invoker = true) as
select c.id as card_id,
       coalesce(sum(t.amount) filter (where t.kind = 'despesa'), 0)
     - coalesce(sum(t.amount) filter (where t.kind = 'receita'), 0)
     - coalesce(sum(t.amount) filter (where t.kind = 'pagamento_fatura'), 0) as used
from public.cards c
left join public.transactions t on t.card_id = c.id
group by c.id;

create or replace view public.card_invoices with (security_invoker = true) as
select card_id, invoice_month,
       coalesce(sum(amount) filter (where kind = 'despesa'), 0)
     - coalesce(sum(amount) filter (where kind = 'receita'), 0)          as total,
       coalesce(sum(amount) filter (where kind = 'pagamento_fatura'), 0) as paid
from public.transactions
where card_id is not null and invoice_month is not null
group by card_id, invoice_month;

create or replace view public.monthly_summary with (security_invoker = true) as
select date_trunc('month', date)::date as month,
       coalesce(sum(amount) filter (where kind = 'receita' and card_id is null), 0) as receitas,
       coalesce(sum(amount) filter (where kind = 'despesa'), 0)
     - coalesce(sum(amount) filter (where kind = 'receita' and card_id is not null), 0) as despesas
from public.transactions
group by 1;

-- Lixeira: guarda o que foi excluído por 7 dias para o "Desfazer"
create table if not exists public.trash (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label      text not null,
  payload    jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.trash enable row level security;
drop policy if exists "dono_trash" on public.trash;
create policy "dono_trash" on public.trash for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A função de cadastro inicial só deve rodar pelo gatilho, nunca pela API
revoke execute on function public.seed_new_user() from public, anon, authenticated;
