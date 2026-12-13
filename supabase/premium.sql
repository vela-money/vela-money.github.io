-- Vela Premium payments on the website (PayHere). Pay each time: one month or one year, nothing renews by itself.
-- Run once in Supabase > SQL Editor > New query > Run. Safe to run again.
-- People can read only their own rows. Only the server functions (vela-pay, vela-pay-notify) can write.

-- Who has Premium, and until when.
create table if not exists public.vela_premium (
    user_id uuid primary key references auth.users (id) on delete cascade,
    plan text not null check (plan in ('month', 'year', 'life')),
    paid_until timestamptz not null,
    updated_at timestamptz not null default now()
);
-- 'life': Premium given by Vela for life (see premium-gift.sql). Older copies of this table only allowed month and year.
alter table public.vela_premium drop constraint if exists vela_premium_plan_check;
alter table public.vela_premium add constraint vela_premium_plan_check check (plan in ('month', 'year', 'life'));
alter table public.vela_premium enable row level security;
drop policy if exists "read own premium" on public.vela_premium;
create policy "read own premium" on public.vela_premium for select to authenticated using (auth.uid() = user_id);

-- Each payment started on the website. The amount is set by the server, never by the page.
-- No card details are kept: PayHere takes the card, Vela only gets "paid" or "not paid".
create table if not exists public.vela_payments (
    order_id text primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    plan text not null check (plan in ('month', 'year')),
    amount numeric(10, 2) not null,
    currency text not null default 'LKR',
    status text not null default 'pending', -- pending, paid, cancelled, failed, chargedback
    payment_id text,
    method text,
    created_at timestamptz not null default now(),
    paid_at timestamptz
);
create index if not exists vela_payments_user on public.vela_payments (user_id, created_at desc);
alter table public.vela_payments enable row level security;
drop policy if exists "read own payments" on public.vela_payments;
create policy "read own payments" on public.vela_payments for select to authenticated using (auth.uid() = user_id);

-- A payment PayHere confirmed: marks the order paid and adds its month or year to Premium, in one step.
-- Adding to the end of a Premium that's still on, so paying early never loses days.
-- Returns the new end date, or null if this order was already counted (PayHere can send the same notice twice).
create or replace function public.vela_premium_paid(p_order text, p_payment text, p_method text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
    o public.vela_payments;
    span interval;
    until timestamptz;
begin
    update public.vela_payments
       set status = 'paid', paid_at = now(), payment_id = p_payment, method = p_method
     where order_id = p_order and status <> 'paid'
     returning * into o;
    if not found then return null; end if;
    span := case when o.plan = 'year' then interval '1 year' else interval '1 month' end;
    insert into public.vela_premium as p (user_id, plan, paid_until, updated_at)
    values (o.user_id, o.plan, now() + span, now())
    on conflict (user_id) do update
       set plan = case when p.plan = 'life' then 'life' else excluded.plan end, -- a lifetime gift stays a lifetime gift
           paid_until = case when p.plan = 'life' then p.paid_until else greatest(p.paid_until, now()) + span end,
           updated_at = now()
    returning paid_until into until;
    return until;
end;
$$;

-- A paid order taken back (chargeback): its time comes off Premium again.
create or replace function public.vela_premium_taken_back(p_order text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    o public.vela_payments;
begin
    update public.vela_payments set status = 'chargedback'
     where order_id = p_order and status = 'paid'
     returning * into o;
    if not found then return; end if;
    update public.vela_premium
       set paid_until = case when plan = 'life' then paid_until else paid_until - case when o.plan = 'year' then interval '1 year' else interval '1 month' end end,
           updated_at = now()
     where user_id = o.user_id;
end;
$$;

revoke all on function public.vela_premium_paid(text, text, text) from public, anon, authenticated;
revoke all on function public.vela_premium_taken_back(text) from public, anon, authenticated;
grant execute on function public.vela_premium_paid(text, text, text) to service_role;
grant execute on function public.vela_premium_taken_back(text) to service_role;
