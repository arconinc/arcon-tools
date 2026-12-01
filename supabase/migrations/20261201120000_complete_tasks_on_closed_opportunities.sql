-- One-time cleanup: open tasks on won/lost opportunities (mostly Insightly imports) are done.
update crm_tasks t
set status = 'completed', progress = 100, updated_at = now()
from crm_opportunities o
where t.opportunity_id = o.id
  and o.status in ('won', 'lost')
  and t.status <> 'completed';
