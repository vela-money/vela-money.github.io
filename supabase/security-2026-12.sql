-- Vela database check, 14 Dec 2026: privacy and security fixes. Safe to run again.
-- 1. Names and photos: each person reads only their own profile (before: anyone, even without an account).
-- 2. Visitors who aren't signed in get no access to any table (every table needs a signed-in person anyway).
-- 3. Server-only helper functions can't be called from outside.
-- 4. Photo storage: a private "receipts" space and an "avatars" space, each person only in their own folder.
-- 5. Payment records stay (without the person) when an account is deleted: shops must keep sales records.
-- 6. Privacy rules read the signed-in person once per query, not once per row (faster with many entries).

-- 1. Profiles: own profile only
drop policy if exists "Profiles are readable" on public.profiles;
drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- 2. No table rights for visitors who aren't signed in
do $$ declare t record; begin
    for t in select tablename from pg_tables where schemaname = 'public' loop
        execute format('revoke all on public.%I from anon', t.tablename);
    end loop;
end $$;
alter default privileges in schema public revoke all on tables from anon;

-- Own rows only, signed in only (same rules as before, written the faster way)
drop policy if exists "Users read own records" on public.vela_records;
drop policy if exists "Users insert own records" on public.vela_records;
drop policy if exists "Users update own records" on public.vela_records;
drop policy if exists "Users delete own records" on public.vela_records;
create policy "Users read own records" on public.vela_records for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own records" on public.vela_records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own records" on public.vela_records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own records" on public.vela_records for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users read own settings" on public.vela_settings;
drop policy if exists "Users insert own settings" on public.vela_settings;
drop policy if exists "Users update own settings" on public.vela_settings;
create policy "Users read own settings" on public.vela_settings for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own settings" on public.vela_settings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own settings" on public.vela_settings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Read own devices" on public.vela_devices;
create policy "Read own devices" on public.vela_devices for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Read own device settings" on public.vela_device_settings;
create policy "Read own device settings" on public.vela_device_settings for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Read own sign-in requests" on public.vela_login_requests;
create policy "Read own sign-in requests" on public.vela_login_requests for select to authenticated using ((select auth.uid()) = user_id);
create index if not exists vela_login_requests_user on public.vela_login_requests (user_id, created_at desc);
drop policy if exists "read own premium" on public.vela_premium;
create policy "read own premium" on public.vela_premium for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "read own payments" on public.vela_payments;
create policy "read own payments" on public.vela_payments for select to authenticated using ((select auth.uid()) = user_id);

-- 3. Server-only functions
alter function public.handle_new_user() set search_path = '';
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, full_name, avatar_url, updated_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'full_name', 'Vela User'),
    new.raw_user_meta_data->>'avatar_url',
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.vela_hash(text) from public, anon;

-- 4. Photo storage. Receipts are private (only the owner, through a link that expires); profile photos are shown
-- by their address. Nobody can list other people's files. 5 MB, pictures only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Allow authenticated users to upload avatars" on storage.objects;
drop policy if exists "Allow public to read avatars" on storage.objects;
drop policy if exists "Allow users to update their own avatars" on storage.objects;
drop policy if exists "Own photos: read" on storage.objects;
drop policy if exists "Own photos: add" on storage.objects;
drop policy if exists "Own photos: change" on storage.objects;
drop policy if exists "Own photos: delete" on storage.objects;
create policy "Own photos: read" on storage.objects for select to authenticated
    using (bucket_id in ('receipts', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own photos: add" on storage.objects for insert to authenticated
    with check (bucket_id in ('receipts', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own photos: change" on storage.objects for update to authenticated
    using (bucket_id in ('receipts', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id in ('receipts', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own photos: delete" on storage.objects for delete to authenticated
    using (bucket_id in ('receipts', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 5. Payment records are kept when an account is deleted (the person is removed from them, the sale stays)
alter table public.vela_payments alter column user_id drop not null;
alter table public.vela_payments drop constraint if exists vela_payments_user_id_fkey;
alter table public.vela_payments add constraint vela_payments_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;

-- A refund given in PayHere's portal: run  select public.vela_premium_refunded('V...order id...');
-- Marks the order refunded and takes its month or year off Premium (a gift for life is never touched).
alter table public.vela_payments drop constraint if exists vela_payments_status_check;
create or replace function public.vela_premium_refunded(p_order text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare o public.vela_payments; until timestamptz;
begin
    update public.vela_payments set status = 'refunded' where order_id = p_order and status = 'paid' returning * into o;
    if not found or o.user_id is null then return null; end if;
    update public.vela_premium
       set paid_until = case when plan = 'life' then paid_until
                             else paid_until - case when o.plan = 'year' then interval '1 year' else interval '1 month' end end,
           updated_at = now()
     where user_id = o.user_id
     returning paid_until into until;
    return until;
end;
$$;
revoke all on function public.vela_premium_refunded(text) from public, anon, authenticated;
