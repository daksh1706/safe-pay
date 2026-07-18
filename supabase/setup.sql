-- Run this in the Supabase SQL editor (https://supabase.com/dashboard/project/fpxeqllproplyohwujrs/sql/new)
-- This drops the old table, trigger, and function, then creates them with the correct columns.

-- 1. Clean up old trigger & table to avoid conflict
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user;
drop table if exists public.supabase_transactions;
drop table if exists public.bank_accounts;
drop table if exists public.profiles;

-- 2. Create profiles table with WebAuthn and Face image columns
create table public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  name                   text not null,
  email                  text not null,
  phone                  text not null,
  upi_id                 text unique not null,
  face_image_url         text,
  webauthn_credential_id text,
  webauthn_public_key    text,
  hashed_password        text,
  hashed_phone           text,
  created_at             timestamptz default now()
);

-- 3. Create bank_accounts table to hold user balances
create table public.bank_accounts (
  id         uuid primary key references auth.users(id) on delete cascade,
  upi_id     text unique not null,
  bank_name  text not null,
  balance    numeric(12, 2) not null default 85420.50,
  created_at timestamptz default now()
);

-- 4. Create supabase_transactions table to log transactions
create table public.supabase_transactions (
  id                text primary key,
  sender_upi        text not null,
  receiver_upi      text not null,
  amount            numeric(12, 2) not null,
  status            text not null,
  fraud_probability numeric(5, 4),
  risk_band         text,
  decision          text,
  payee_name        text,
  created_at        timestamptz default now()
);

-- 5. Enable RLS and setup policies
alter table public.profiles enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.supabase_transactions enable row level security;

-- Profiles policies
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Service role full access on profiles"
  on public.profiles for all
  using (true)
  with check (true);

-- Bank accounts policies
create policy "Users can view own bank account"
  on public.bank_accounts for select
  using (auth.uid() = id);

create policy "Service role full access on bank accounts"
  on public.bank_accounts for all
  using (true)
  with check (true);

-- Transactions policies
create policy "Users can view own transactions"
  on public.supabase_transactions for select
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
      and (profiles.upi_id = sender_upi or profiles.upi_id = receiver_upi)
    )
  );

create policy "Service role full access on transactions"
  on public.supabase_transactions for all
  using (true)
  with check (true);

-- 6. Create trigger function to copy metadata automatically on auth.signUp and init bank account
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  -- Insert profile
  insert into public.profiles (
    id,
    name,
    email,
    phone,
    upi_id,
    face_image_url,
    webauthn_credential_id,
    webauthn_public_key,
    hashed_password,
    hashed_phone
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', 'User'),
    new.email,
    coalesce(new.raw_user_meta_data->>'phone', ''),
    coalesce(new.raw_user_meta_data->>'upi_id', split_part(new.email, '@', 1) || '@upi'),
    new.raw_user_meta_data->>'face_image_url',
    new.raw_user_meta_data->>'webauthn_credential_id',
    new.raw_user_meta_data->>'webauthn_public_key',
    new.raw_user_meta_data->>'hashed_password',
    new.raw_user_meta_data->>'hashed_phone'
  )
  on conflict (id) do update set
    name = excluded.name,
    email = excluded.email,
    phone = excluded.phone,
    upi_id = excluded.upi_id,
    face_image_url = excluded.face_image_url,
    webauthn_credential_id = excluded.webauthn_credential_id,
    webauthn_public_key = excluded.webauthn_public_key,
    hashed_password = excluded.hashed_password,
    hashed_phone = excluded.hashed_phone;

  -- Create bank account entry automatically for the user
  insert into public.bank_accounts (
    id,
    upi_id,
    bank_name,
    balance
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'upi_id', split_part(new.email, '@', 1) || '@upi'),
    'Sentinel Bank',
    85420.50
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- 7. Attach trigger
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
