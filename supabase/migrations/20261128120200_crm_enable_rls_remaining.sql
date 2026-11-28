-- Turns on row-level security for the CRM tables that were still readable and writable with the anon key.
-- No policies on purpose: the app reads and writes these tables with the service role only.

alter table public.crm_artwork                   enable row level security;
alter table public.crm_brand_data                enable row level security;
alter table public.crm_comment_attachments       enable row level security;
alter table public.crm_contacts                  enable row level security;
alter table public.crm_customers                 enable row level security;
alter table public.crm_entity_tags               enable row level security;
alter table public.crm_files                     enable row level security;
alter table public.crm_opportunities             enable row level security;
alter table public.crm_opportunity_stage_history enable row level security;
alter table public.crm_sales_goals               enable row level security;
alter table public.crm_tags                      enable row level security;
alter table public.crm_task_attachments          enable row level security;
alter table public.crm_task_comments             enable row level security;
alter table public.crm_task_history              enable row level security;
alter table public.crm_tasks                     enable row level security;
