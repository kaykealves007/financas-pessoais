-- 0006: agenda de vencimentos (assinatura .ics no Google Agenda / Calendário do iPhone)
-- Cada usuário pode gerar um link secreto (token aleatório). Quem tem o link
-- enxerga apenas datas e valores a vencer daquele usuário, nada além disso.

alter table public.user_settings add column if not exists calendar_token uuid unique;

create or replace function public.agenda_feed(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_days int;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_items jsonb;
begin
  if p_token is null then
    return null;
  end if;

  select user_id, alert_days into v_user, v_days
  from public.user_settings where calendar_token = p_token;
  if v_user is null then
    return null;
  end if;

  with itens as (
    -- Contas e receitas pendentes (fora do cartão)
    select 'tx-' || t.id as uid, t.description as title, t.date as due, t.amount as amount,
           t.kind::text as kind, '/lancamentos/' || t.id as url
    from public.transactions t
    where t.user_id = v_user and t.paid = false and t.card_id is null
      and t.kind in ('despesa', 'receita')
      and t.date between v_today - 30 and v_today + 120

    union all
    -- Faturas de cartão em aberto
    select 'fatura-' || c.id || '-' || to_char(i.invoice_month, 'YYYY-MM'),
           'Fatura ' || c.name,
           make_date(extract(year from i.invoice_month)::int, extract(month from i.invoice_month)::int,
                     least(c.due_day, extract(day from (date_trunc('month', i.invoice_month) + interval '1 month - 1 day'))::int)),
           i.total - i.paid, 'fatura',
           '/contas/cartao/' || c.id || '?f=' || to_char(i.invoice_month, 'YYYY-MM')
    from public.cards c
    join public.card_invoices i on i.card_id = c.id
    where c.user_id = v_user and c.archived = false
      and i.total - i.paid > 0.009
      and i.invoice_month between date_trunc('month', v_today - 40)::date and v_today + 120

    union all
    -- Próxima parcela de cada dívida
    select 'divida-' || d.id || '-' || (d.paid_installments + 1),
           d.name || ' (parcela ' || (d.paid_installments + 1) || '/' || d.total_installments || ')',
           (d.first_due_date + make_interval(months => d.paid_installments))::date,
           d.installment_amount, 'divida', '/patrimonio'
    from public.debts d
    where d.user_id = v_user and d.first_due_date is not null
      and d.paid_installments < d.total_installments
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'uid', uid, 'title', title, 'due', due, 'amount', amount, 'kind', kind, 'url', url)
           order by due), '[]'::jsonb)
  into v_items
  from itens
  where due between v_today - 30 and v_today + 120;

  return jsonb_build_object('days', v_days, 'items', v_items);
end;
$$;

revoke all on function public.agenda_feed(uuid) from public;
grant execute on function public.agenda_feed(uuid) to anon, authenticated;
