-- OPERATOR ONLY, AFTER moving traffic back to the old owner-only code.
-- This restores the old application's owner-only access pattern. It does NOT
-- remove new accounts, undo writes, or restore deleted content. Take a backup.
begin;
update public.hb_sessions set revoked_at=now() where revoked_at is null;
grant select,update on public.heisenberg_state to service_role;
grant execute on function public.heisenberg_compare_and_swap(bigint,jsonb) to service_role;
commit;
