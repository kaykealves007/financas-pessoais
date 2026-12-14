-- =====================================================================
-- Finanças Pessoais — melhorias (execute depois do 0001_init.sql)
-- Importação de extrato, regras de categorização, metas ligadas a contas,
-- cotações automáticas, preferências de alerta e checagem de propriedade.
-- =====================================================================

-- Importação: identificador do banco para não importar duas vezes
alter table public.transactions add column if not exists external_id text;
create unique index if not exists transactions_external_uidx
  on public.transactions (user_id, external_id) where external_id is not null;

-- Regras de categorização automática ("ifood" -> Alimentação)
create table if not exists public.category_rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pattern     text not null,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (user_id, pattern)
);

-- Metas podem ter uma conta onde o dinheiro fica guardado
alter table public.goals add column if not exists account_id uuid references public.accounts(id) on delete set null;

-- Cotação automática de investimentos
alter table public.investments add column if not exists ticker text;
alter table public.investments add column if not exists quantity numeric(20,8);
alter table public.investments add column if not exists price_updated_at timestamptz;

-- Preferências de alerta por e-mail
create table if not exists public.user_settings (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  alert_email boolean not null default true,
  alert_days  int not null default 3 check (alert_days between 1 and 15),
  updated_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['category_rules','user_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "dono_%1$s" on public.%1$I', t);
    execute format(
      'create policy "dono_%1$s" on public.%1$I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Segurança: toda conta/cartão/categoria referenciada precisa ser do mesmo usuário
create or replace function public.check_refs()
returns trigger language plpgsql set search_path = public as $$
declare
  j jsonb := to_jsonb(new);
  k text;
begin
  foreach k in array array['account_id','to_account_id','pay_account_id'] loop
    if j ? k and j->>k is not null and not exists (
      select 1 from public.accounts where id = (j->>k)::uuid and user_id = new.user_id) then
      raise exception 'Conta inválida';
    end if;
  end loop;
  if j ? 'card_id' and j->>'card_id' is not null and not exists (
    select 1 from public.cards where id = (j->>'card_id')::uuid and user_id = new.user_id) then
    raise exception 'Cartão inválido';
  end if;
  if j ? 'category_id' and j->>'category_id' is not null and not exists (
    select 1 from public.categories where id = (j->>'category_id')::uuid and user_id = new.user_id) then
    raise exception 'Categoria inválida';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['transactions','recurrences','cards','budgets','goals','category_rules'] loop
    execute format('drop trigger if exists check_refs on public.%I', t);
    execute format('create trigger check_refs before insert or update on public.%I
                    for each row execute function public.check_refs()', t);
  end loop;
end $$;
