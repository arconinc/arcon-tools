-- Optional note on a CRM file attachment (shown on the customer Files list).
alter table public.crm_files add column if not exists note text;
