-- Link an Aturian customer queue entry to the CRM customer created from it ("Add to The Arc").
alter table aturian_customer_queue
  add column if not exists crm_customer_id uuid references crm_customers(id) on delete set null;
