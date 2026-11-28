-- Supplier logins live on this table. With RLS off, the anon key can read and write it.
-- No policies on purpose: the app reads and writes crm_vendors with the service role only.
-- Safe to apply on its own, ahead of the supplier redesign.

alter table public.crm_vendors enable row level security;
