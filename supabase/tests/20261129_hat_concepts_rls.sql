begin;
select plan(18);

select ok((select relrowsecurity from pg_class where oid = 'public.hat_catalog_sync_items'::regclass), 'hat_catalog_sync_items has RLS enabled');
select ok(not has_table_privilege('anon', 'public.hat_catalog_sync_items', 'select,insert,update,delete'), 'anon cannot access hat_catalog_sync_items');
select ok(not has_table_privilege('authenticated', 'public.hat_catalog_sync_items', 'select,insert,update,delete'), 'authenticated cannot access hat_catalog_sync_items');

select ok((select relrowsecurity from pg_class where oid = 'public.hat_concepts'::regclass), 'hat_concepts has RLS enabled');
select ok(not has_table_privilege('anon', 'public.hat_concepts', 'select,insert,update,delete'), 'anon cannot access hat_concepts');
select ok(not has_table_privilege('authenticated', 'public.hat_concepts', 'select,insert,update,delete'), 'authenticated cannot access hat_concepts');

select ok((select relrowsecurity from pg_class where oid = 'public.hat_concept_versions'::regclass), 'hat_concept_versions has RLS enabled');
select ok(not has_table_privilege('anon', 'public.hat_concept_versions', 'select,insert,update,delete'), 'anon cannot access hat_concept_versions');
select ok(not has_table_privilege('authenticated', 'public.hat_concept_versions', 'select,insert,update,delete'), 'authenticated cannot access hat_concept_versions');

select ok((select relrowsecurity from pg_class where oid = 'public.hat_concept_decorations'::regclass), 'hat_concept_decorations has RLS enabled');
select ok(not has_table_privilege('anon', 'public.hat_concept_decorations', 'select,insert,update,delete'), 'anon cannot access hat_concept_decorations');
select ok(not has_table_privilege('authenticated', 'public.hat_concept_decorations', 'select,insert,update,delete'), 'authenticated cannot access hat_concept_decorations');

select ok((select relrowsecurity from pg_class where oid = 'public.hat_concept_emails'::regclass), 'hat_concept_emails has RLS enabled');
select ok(not has_table_privilege('anon', 'public.hat_concept_emails', 'select,insert,update,delete'), 'anon cannot access hat_concept_emails');
select ok(not has_table_privilege('authenticated', 'public.hat_concept_emails', 'select,insert,update,delete'), 'authenticated cannot access hat_concept_emails');

select ok((select relrowsecurity from pg_class where oid = 'public.hat_concept_versions'::regclass), 'version table remains protected for snapshots');
select ok(not has_table_privilege('anon', 'public.hat_concept_versions', 'truncate,references,trigger'), 'anon has no auxiliary version privileges');
select ok(not has_table_privilege('authenticated', 'public.hat_concept_versions', 'truncate,references,trigger'), 'authenticated has no auxiliary version privileges');

select * from finish();
rollback;
