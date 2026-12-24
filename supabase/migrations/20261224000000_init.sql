-- LIFEKEY Supabase schema (mirrors backend/models.py)

create table if not exists public.wallets (
  wallet_id text primary key,
  stellar_address text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists idx_wallets_stellar_address on public.wallets (stellar_address);

create table if not exists public.credentials (
  credential_id text primary key,
  wallet_id text not null references public.wallets (wallet_id) on delete cascade,
  public_key text not null,
  sign_count bigint not null default 0,
  transports text,
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create index if not exists idx_credentials_wallet on public.credentials (wallet_id);

create table if not exists public.devices (
  device_id text primary key,
  wallet_id text not null references public.wallets (wallet_id) on delete cascade,
  device_name text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists idx_devices_wallet on public.devices (wallet_id);

create table if not exists public.sessions (
  session_id text primary key,
  wallet_id text not null references public.wallets (wallet_id) on delete cascade,
  device_id text references public.devices (device_id) on delete set null,
  token_hash text unique,
  token_plain text,
  scope text not null default 'full',
  status text not null default 'active',
  code text,
  device_name text,
  approver_device text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_sessions_wallet on public.sessions (wallet_id);
create index if not exists idx_sessions_device on public.sessions (device_id);
create index if not exists idx_sessions_token_hash on public.sessions (token_hash);

create table if not exists public.backups (
  backup_id text primary key,
  wallet_id text not null references public.wallets (wallet_id) on delete cascade,
  encrypted_blob jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_backups_wallet on public.backups (wallet_id);

create table if not exists public.payment_requests (
  request_id text primary key,
  wallet_id text references public.wallets (wallet_id) on delete set null,
  merchant_name text not null,
  merchant_address text not null,
  amount double precision not null,
  asset text not null,
  memo text,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id text primary key,
  wallet_id text not null references public.wallets (wallet_id) on delete cascade,
  transaction_hash text not null,
  amount double precision not null,
  asset text not null,
  direction text not null,
  counterparty text,
  status text not null default 'confirmed',
  memo text,
  created_at timestamptz not null default now()
);
create index if not exists idx_transactions_wallet on public.transactions (wallet_id);
create index if not exists idx_transactions_hash on public.transactions (transaction_hash);

create table if not exists public.webauthn_challenges (
  wallet_id text not null,
  kind text not null,
  challenge text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (wallet_id, kind)
);

-- Only the Edge Function (service_role key) accesses these tables.
-- RLS with no policies blocks anon/authenticated access via PostgREST.
alter table public.wallets enable row level security;
alter table public.credentials enable row level security;
alter table public.devices enable row level security;
alter table public.sessions enable row level security;
alter table public.backups enable row level security;
alter table public.payment_requests enable row level security;
alter table public.transactions enable row level security;
alter table public.webauthn_challenges enable row level security;
