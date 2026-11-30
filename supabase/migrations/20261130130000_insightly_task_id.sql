-- Source id for tasks imported from Insightly, so re-running the import does not duplicate them.
alter table crm_tasks add column if not exists insightly_task_id text unique;
