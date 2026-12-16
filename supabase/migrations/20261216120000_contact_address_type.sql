-- Contacts already have two address slots (mailing_*, other_*). Record what each one is.
-- Null = unlabelled (existing/imported rows keep showing as Mailing / Other).
alter table public.crm_contacts
  add column if not exists mailing_address_type text check (mailing_address_type in ('office', 'home')),
  add column if not exists other_address_type text check (other_address_type in ('office', 'home'));
