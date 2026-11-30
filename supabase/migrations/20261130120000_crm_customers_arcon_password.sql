-- Move the imported Insightly password onto the customer, matching crm_vendors.arcon_password,
-- so it can be edited like any other field. Plain text. Apply before deploying the code that saves it.
-- insightly_org_secrets is left in place; drop it once the values are checked.

alter table crm_customers add column if not exists arcon_password text;

update crm_customers c
set arcon_password = s.value
from insightly_org_secrets s
where s.customer_id = c.id
  and s.field_name = 'ORGANISATION_FIELD_8'
  and c.arcon_password is null;
