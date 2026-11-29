-- Link an opportunity to the person involved, in addition to the customer.
-- Nullable, and cleared (not cascaded) if the contact is deleted.

alter table crm_opportunities
  add column if not exists contact_id uuid references crm_contacts(id) on delete set null;

create index if not exists idx_crm_opportunities_contact on crm_opportunities(contact_id) where contact_id is not null;
