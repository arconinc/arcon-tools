-- Supplier redesign: new fields plus soft delete. Additive; no existing column is dropped.
-- Export crm_vendors before applying. Apply before deploying the matching code.

alter table public.crm_vendors
  add column if not exists asi_number text,
  add column if not exists preferred_supplier boolean not null default false,
  add column if not exists special_pricing boolean not null default false,
  add column if not exists special_pricing_notes text,
  add column if not exists product_offerings text[] not null default '{}',
  add column if not exists product_offerings_other text,
  add column if not exists outside_rep_name text,
  add column if not exists outside_rep_email text,
  add column if not exists outside_rep_phone text,
  add column if not exists inside_rep_name text,
  add column if not exists inside_rep_email text,
  add column if not exists inside_rep_phone text,
  add column if not exists rush_orders_accepted boolean,
  add column if not exists spec_samples_available boolean,
  add column if not exists spec_sample_parameters text,
  add column if not exists deleted_at timestamptz;

-- Existing single sales rep becomes the outside rep.
update public.crm_vendors
set outside_rep_name = sales_rep_name, outside_rep_email = sales_rep_email
where outside_rep_name is null and outside_rep_email is null
  and (sales_rep_name is not null or sales_rep_email is not null);

-- Records that already have rush details count as accepting rush orders.
update public.crm_vendors
set rush_orders_accepted = true
where rush_orders_accepted is null
  and coalesce(rush_order_email, rush_art_email, rush_order_cutoff) is not null;

-- Keeps the spec sample supplier picker working.
update public.crm_vendors
set product_offerings = array['Promotional Products']
where product_offerings = '{}' and (specialty = 'Promo' or product_line = 'Promo');
