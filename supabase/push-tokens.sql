-- Vela: push notifications for sign-in requests ("Is this you signing in?") even when Vela is closed.
-- Run once after device-approval.sql: Dashboard > SQL Editor > New query > paste all of this > Run. Safe to run again.
--
-- * Each phone saves its own Firebase push token on its row in vela_devices, proving it is that phone with its
--   own secret (the same way it approves sign-ins). Nobody can read or change another phone's token.
-- * The vela-push Edge Function (service role) reads the tokens of the account's approved phones and sends them
--   the question. The token is cleared when Firebase says it is no longer valid.

alter table public.vela_devices add column if not exists push_token text;
alter table public.vela_devices add column if not exists push_at timestamptz;

create or replace function public.vela_set_push_token(p_device text, p_secret text, p_token text) returns boolean
language plpgsql security definer set search_path = public, extensions
as $$
declare
    uid uuid := auth.uid();
begin
    if uid is null then raise exception 'not signed in'; end if;
    -- One phone, one token: the same token on another of your rows (an old install) is taken off it.
    if coalesce(p_token, '') <> '' then
        update public.vela_devices set push_token = null where user_id = uid and push_token = p_token and device_id <> p_device;
    end if;
    update public.vela_devices set push_token = nullif(left(coalesce(p_token, ''), 4096), ''), push_at = now()
        where user_id = uid and device_id = p_device and secret_hash = public.vela_hash(p_secret);
    return found;
end $$;

revoke all on function public.vela_set_push_token(text, text, text) from public, anon;
grant execute on function public.vela_set_push_token(text, text, text) to authenticated;
