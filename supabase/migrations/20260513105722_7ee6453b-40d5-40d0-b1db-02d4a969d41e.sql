-- Customers (baki/credit ledger)
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  phone text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_user_idx on public.customers(user_id);
create index customers_phone_idx on public.customers(user_id, phone);
alter table public.customers enable row level security;
create policy "customers own all" on public.customers for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create trigger customers_updated_at before update on public.customers for each row execute function public.set_updated_at();

create table public.customer_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  customer_id uuid not null references public.customers(id) on delete cascade,
  session_id uuid,
  kind text not null check (kind in ('credit','payment')),
  amount numeric not null check (amount >= 0),
  item_name text,
  telco text,
  payment_method text not null default 'cash',
  note text,
  entry_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ledger_user_customer_idx on public.customer_ledger(user_id, customer_id);
create index ledger_user_date_idx on public.customer_ledger(user_id, entry_date desc);
alter table public.customer_ledger enable row level security;
create policy "ledger own all" on public.customer_ledger for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create trigger ledger_updated_at before update on public.customer_ledger for each row execute function public.set_updated_at();

-- Add telco company column to quick_entries (Robi/Airtel/etc)
alter table public.quick_entries add column if not exists telco text;