begin;
alter table public.hb_sessions alter column expires_at set default now()+interval '15 minutes';
update public.hb_sessions set expires_at=least(expires_at,created_at+interval '8 hours',now()+interval '15 minutes');
create or replace function public.hb_session(p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 -- Refresh only nearing sessions, never expired/revoked ones. Absolute lifetime stays bounded.
 update public.hb_sessions s set expires_at=least(now()+interval '15 minutes',s.created_at+interval '8 hours')
 from public.hb_accounts a
 where s.id=p_session and s.token_digest=p_digest and s.revoked_at is null
 and s.expires_at>now() and s.expires_at<now()+interval '7 minutes 30 seconds'
 and s.created_at>now()-interval '8 hours'
 and a.id=s.account_id and a.status='active' and a.credential_version=s.credential_version;
 select to_jsonb(a) into result from public.hb_sessions s join public.hb_accounts a on a.id=s.account_id
 where s.id=p_session and s.token_digest=p_digest and s.revoked_at is null and s.expires_at>now()
 and s.created_at>now()-interval '8 hours' and a.status='active' and a.credential_version=s.credential_version;
 return result;
end $$;
revoke all on function public.hb_session(uuid,text) from public,anon,authenticated;
grant execute on function public.hb_session(uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
