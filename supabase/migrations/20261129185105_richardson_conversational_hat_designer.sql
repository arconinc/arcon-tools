-- Richardson conversational hat designer.
-- All access remains server-side through authenticated route handlers and the
-- service-role client. Client database roles receive no direct table access.

alter table public.hat_styles
  add column if not exists source_product_id text,
  add column if not exists source_hash text,
  add column if not exists last_seen_at timestamptz,
  add column if not exists missing_sync_count integer not null default 0,
  add column if not exists inventory_status text not null default 'unverified'
    check (inventory_status in ('unverified', 'available', 'limited', 'unavailable')),
  add column if not exists inventory jsonb,
  add column if not exists inventory_checked_at timestamptz;

alter table public.hat_colors
  add column if not exists source_color_id text,
  add column if not exists image_views jsonb not null default '{}'::jsonb,
  add column if not exists inventory_status text not null default 'unverified'
    check (inventory_status in ('unverified', 'available', 'limited', 'unavailable')),
  add column if not exists inventory jsonb,
  add column if not exists inventory_checked_at timestamptz;

alter table public.hat_catalog_syncs
  add column if not exists new_count integer not null default 0,
  add column if not exists changed_count integer not null default 0,
  add column if not exists unchanged_count integer not null default 0,
  add column if not exists failed_count integer not null default 0,
  add column if not exists newly_missing_count integer not null default 0;

create table if not exists public.hat_catalog_sync_items (
  id uuid primary key default gen_random_uuid(),
  sync_id uuid not null references public.hat_catalog_syncs(id) on delete cascade,
  style_id uuid references public.hat_styles(id) on delete set null,
  source_url text not null,
  outcome text not null check (outcome in ('new', 'changed', 'unchanged', 'failed', 'newly_missing', 'deactivated')),
  message text,
  created_at timestamptz not null default now()
);
create index if not exists idx_hat_catalog_sync_items_sync
  on public.hat_catalog_sync_items(sync_id, created_at);

create table if not exists public.hat_concepts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.crm_customers(id) on delete cascade,
  title text not null,
  status text not null default 'draft'
    check (status in ('draft', 'ready_to_share', 'email_sent', 'revised', 'archived')),
  current_version integer not null default 0,
  created_by uuid not null references public.users(id),
  updated_by uuid not null references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_hat_concepts_customer
  on public.hat_concepts(customer_id, updated_at desc);

create table if not exists public.hat_concept_versions (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.hat_concepts(id) on delete cascade,
  version integer not null,
  session_id uuid references public.hat_mockup_sessions(id) on delete set null,
  requirements jsonb not null default '{}'::jsonb,
  catalog_snapshot jsonb not null,
  rendered_views jsonb not null default '[]'::jsonb,
  notes text,
  created_by uuid not null references public.users(id),
  created_at timestamptz not null default now(),
  unique (concept_id, version)
);
create index if not exists idx_hat_concept_versions_concept
  on public.hat_concept_versions(concept_id, version desc);

create table if not exists public.hat_concept_decorations (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.hat_concept_versions(id) on delete cascade,
  artwork_id uuid references public.crm_artwork(id) on delete set null,
  location text not null check (location in ('front', 'left', 'right', 'back')),
  method text not null,
  placement jsonb not null default '{}'::jsonb,
  production_notes text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_hat_concept_decorations_version
  on public.hat_concept_decorations(version_id, sort_order);

create table if not exists public.hat_concept_emails (
  id uuid primary key default gen_random_uuid(),
  concept_version_id uuid not null references public.hat_concept_versions(id) on delete restrict,
  customer_id uuid not null references public.crm_customers(id) on delete cascade,
  contact_id uuid references public.crm_contacts(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'sending', 'sent', 'failed')),
  recipient text not null,
  subject text not null,
  body_text text not null,
  body_html text not null,
  image_urls jsonb not null default '[]'::jsonb,
  provider_id text,
  error text,
  attempt_count integer not null default 0,
  sent_by uuid references public.users(id),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_hat_concept_emails_customer
  on public.hat_concept_emails(customer_id, created_at desc);
create unique index if not exists idx_hat_concept_emails_version_recipient
  on public.hat_concept_emails(concept_version_id, recipient);

alter table public.hat_catalog_sync_items enable row level security;
alter table public.hat_concepts enable row level security;
alter table public.hat_concept_versions enable row level security;
alter table public.hat_concept_decorations enable row level security;
alter table public.hat_concept_emails enable row level security;

revoke all on table public.hat_catalog_sync_items from anon, authenticated;
revoke all on table public.hat_concepts from anon, authenticated;
revoke all on table public.hat_concept_versions from anon, authenticated;
revoke all on table public.hat_concept_decorations from anon, authenticated;
revoke all on table public.hat_concept_emails from anon, authenticated;
