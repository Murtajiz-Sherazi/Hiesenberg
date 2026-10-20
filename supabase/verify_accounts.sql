-- Run with a database-owner connection, during a staging maintenance window.
-- Outputs counts/digests only, never credentials or personal records.
select m.migration,m.owner_revision as before_revision,s.revision as current_revision,
 m.owner_digest=encode(sha256(convert_to(s.data::text,'UTF8')),'hex') as owner_content_unchanged
 from public.hb_migration_audit m join public.heisenberg_state s on s.account_id='owner';
select account_type,count(*) from public.hb_accounts group by account_type;
select count(*) as orphan_workspaces from public.heisenberg_state s left join public.hb_accounts a on a.id=s.account_id where a.id is null;
select tablename,rowsecurity from pg_tables where schemaname='public' and (tablename like 'hb_%' or tablename='heisenberg_state');
select p.proname,has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as client_execute
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'hb_%';
