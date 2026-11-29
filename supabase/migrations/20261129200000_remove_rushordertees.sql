-- Richardson-only catalog: remove all RushOrderTees data and crawl bookkeeping.
-- DESTRUCTIVE. Apply only after the matching code is deployed.
-- Also empty the hat-blanks storage bucket from the dashboard (Supabase blocks
-- deleting storage objects with SQL).

begin;

-- Chat sessions refer to the old catalog. Concept versions keep their snapshot
-- (session_id is set null).
delete from public.hat_mockup_sessions;

-- Old saved mockups, replaced by hat_concepts.
drop table if exists public.hat_mockups;

-- Cascades to colors, geometry and decoration methods.
delete from public.hat_styles where vendor = 'rushordertees';

drop table if exists public.hat_catalog_sync_items;
drop table if exists public.hat_catalog_syncs;

alter table public.hat_styles
  alter column vendor set default 'richardson',
  alter column url drop not null,
  alter column slug drop not null,
  drop constraint if exists hat_styles_vendor_slug_key,
  add constraint hat_styles_vendor_style_number_key unique (vendor, style_number),
  drop column if exists etag,
  drop column if exists last_modified,
  drop column if exists source_hash,
  drop column if exists missing_sync_count,
  drop column if exists price_breaks;

commit;
