-- Vela: prove a phone number with WhatsApp (free: the person sends the message, Vela sends none).
-- Run this once in Supabase: Dashboard > SQL Editor > New query > paste all of this > Run. Safe to run again.
--
-- How it works
-- * The app asks for a check: one row here, with a one-time code (only its SHA-256 hash is kept) for 10 minutes.
-- * The person sends that code to Vela's WhatsApp. WhatsApp tells the vela-whatsapp function which number it came from.
-- * The same number: it becomes the account's confirmed phone. Any other number: nothing is saved.
-- * Rows are removed after a day, and with the account.

create table if not exists public.vela_phone_checks (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    phone text not null,
    code_hash text not null unique,
    state text not null default 'waiting' check (state in ('waiting', 'checking', 'verified', 'other_number', 'hidden', 'taken', 'error')),
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default now() + interval '10 minutes'
);
create index if not exists vela_phone_checks_user on public.vela_phone_checks (user_id, created_at);

alter table public.vela_phone_checks enable row level security;
-- No policies on purpose, and no rights for the app: only the vela-whatsapp function reads or changes this.
revoke all on public.vela_phone_checks from anon, authenticated;
grant select, insert, update, delete on public.vela_phone_checks to service_role;
