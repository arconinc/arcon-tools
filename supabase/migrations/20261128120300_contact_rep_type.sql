-- Contacts linked to a supplier can be marked as its inside or outside sales rep.
-- Replaces the typed-in rep fields on crm_vendors (those columns stay, unused).
-- Apply after 20261128120100_supplier_redesign.sql.

alter table public.crm_contacts
  add column if not exists rep_type text check (rep_type in ('inside', 'outside'));

-- Existing supplier contacts whose title already says which they are.
update public.crm_contacts
set rep_type = case when title ilike 'inside%' then 'inside' else 'outside' end
where vendor_id is not null and rep_type is null
  and (title ilike 'inside%' or title ilike 'outside%')
  and title not ilike '%inside and outside%';

-- Reps that exist only as text on the supplier become contacts, unless that person is already linked.
insert into public.crm_contacts (first_name, last_name, email, phone, type_of_contact, vendor_id, rep_type, created_by)
select
  split_part(coalesce(nullif(trim(r.name), ''), r.email), ' ', 1),
  trim(substr(coalesce(nullif(trim(r.name), ''), r.email), length(split_part(coalesce(nullif(trim(r.name), ''), r.email), ' ', 1)) + 1)),
  nullif(trim(r.email), ''),
  nullif(trim(r.phone), ''),
  'Vendor',
  v.id,
  r.rep_type,
  v.created_by
from public.crm_vendors v
cross join lateral (values
  ('outside', v.outside_rep_name, v.outside_rep_email, v.outside_rep_phone),
  ('inside',  v.inside_rep_name,  v.inside_rep_email,  v.inside_rep_phone)
) as r(rep_type, name, email, phone)
where coalesce(nullif(trim(r.name), ''), nullif(trim(r.email), '')) is not null
  and not exists (
    select 1 from public.crm_contacts c
    where c.vendor_id = v.id and c.deleted_at is null
      and (lower(c.email) = lower(trim(r.email))
        or lower(trim(c.first_name || ' ' || c.last_name)) = lower(trim(r.name)))
  );
