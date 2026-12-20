-- Vela Premium for life, given by Vela (no payment). Run premium.sql first (once), then this.
-- Supabase > SQL Editor > New query > paste > Run. Safe to run again.
-- The accounts are found by the start of their user id (as shown in the Table Editor).
insert into public.vela_premium (user_id, plan, paid_until, updated_at)
select u.id, 'life', timestamptz '2999-12-31 00:00:00+00', now()
  from auth.users u
 where u.id::text like 'd04d96bb-457f-4a18-b3d4-55%'   -- Dinsara Semitha
    or u.id::text like 'c95314ae-a279-4e5f-918a-0fc%'  -- Gimhan Theekshana
    or u.id::text like 'bd915dd1-0bfa-4d76-886e-09%'   -- Rabita
    or u.id::text like 'f8dabba7-055e-4b57-b038-%'     -- Punthara Thirani (2026-12-20)
on conflict (user_id) do update
   set plan = 'life', paid_until = excluded.paid_until, updated_at = now();

-- Check: should list the 4 accounts with plan "life".
select u.email, p.plan, p.paid_until
  from public.vela_premium p join auth.users u on u.id = p.user_id
 where p.plan = 'life';
