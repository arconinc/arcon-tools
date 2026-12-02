-- Per-vendor sharing for Internal Vendors. Amy and Aaron are the only administrators
-- (internal_vendor_access.can_manage = true); everyone else sees only vendors shared with them.
-- RLS on with no policies: only the service role reads this, after the app checks access.

create table if not exists public.internal_vendor_grants (
  vendor_id uuid not null references public.internal_vendors(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  granted_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (vendor_id, user_id)
);

create index if not exists internal_vendor_grants_user_idx on public.internal_vendor_grants (user_id);

alter table public.internal_vendor_grants enable row level security;

-- Aaron becomes an administrator like Amy.
update public.internal_vendor_access
set can_manage = true
where user_id in (select id from public.users where email in ('amyw@arconinc.com', 'awheatcraft@arconinc.com'));

-- The old "give a person access to everything" list is gone. Anyone else on it keeps nothing
-- until a vendor is shared with them. Run this to see who that affects before applying:
--   select u.email from internal_vendor_access a join users u on u.id = a.user_id where not a.can_manage;
delete from public.internal_vendor_access
where user_id not in (select id from public.users where email in ('amyw@arconinc.com', 'awheatcraft@arconinc.com'));
