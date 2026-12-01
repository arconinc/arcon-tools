-- Accounting "Internal Vendors": logins for non-sales vendors (bank, credit card, internet).
-- Its own access list, not the groups system, because any admin can edit groups.
-- RLS on with no policies: only the service role reads these, after the app checks the list.

create table if not exists public.internal_vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website text,
  account_number text,
  notes text,
  username_enc jsonb,
  password_enc jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.internal_vendor_access (
  user_id uuid primary key references public.users(id) on delete cascade,
  can_manage boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.internal_vendors enable row level security;
alter table public.internal_vendor_access enable row level security;

-- Amy manages the list. Aaron has access.
insert into public.internal_vendor_access (user_id, can_manage)
select id, email = 'amyw@arconinc.com'
from public.users
where email in ('amyw@arconinc.com', 'awheatcraft@arconinc.com')
on conflict (user_id) do nothing;
