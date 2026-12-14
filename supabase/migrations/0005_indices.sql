-- 0005: índices nas chaves estrangeiras (recomendação do Supabase Advisor)
-- Acelera os filtros por usuário (RLS) e as junções das views.

create index if not exists accounts_user_idx            on public.accounts (user_id);
create index if not exists cards_user_idx               on public.cards (user_id);
create index if not exists cards_pay_account_idx        on public.cards (pay_account_id);
create index if not exists debts_user_idx               on public.debts (user_id);
create index if not exists goals_user_idx               on public.goals (user_id);
create index if not exists goals_account_idx            on public.goals (account_id);
create index if not exists investments_user_idx         on public.investments (user_id);
create index if not exists recurrences_user_idx         on public.recurrences (user_id);
create index if not exists recurrences_account_idx      on public.recurrences (account_id);
create index if not exists recurrences_card_idx         on public.recurrences (card_id);
create index if not exists recurrences_category_idx     on public.recurrences (category_id);
create index if not exists budgets_category_idx         on public.budgets (category_id);
create index if not exists category_rules_category_idx  on public.category_rules (category_id);
create index if not exists transactions_account_idx     on public.transactions (account_id);
create index if not exists transactions_to_account_idx  on public.transactions (to_account_id);
create index if not exists transactions_category_idx    on public.transactions (category_id);
create index if not exists trash_user_idx               on public.trash (user_id);
