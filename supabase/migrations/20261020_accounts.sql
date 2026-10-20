-- Rehearse with a restored STAGING backup first. Never resets the owner document.
begin;
create table if not exists public.hb_migration_audit (
 migration text primary key, owner_revision bigint not null, owner_digest text not null, created_at timestamptz not null default now()
);
insert into public.hb_migration_audit(migration,owner_revision,owner_digest)
 select '20261020_accounts',revision,encode(sha256(convert_to(data::text,'UTF8')),'hex') from public.heisenberg_state where account_id='owner'
 on conflict(migration) do nothing;
create table if not exists public.hb_accounts (
 id text primary key default gen_random_uuid()::text,
 display_name text not null check(length(display_name) between 1 and 80),
 account_type text not null check(account_type in ('ADMIN','DEMO','USER')),
 status text not null default 'active' check(status in ('active','suspended','revoked')),
 credential_version integer not null default 1 check(credential_version > 0),
 permissions jsonb not null default '["goals.read","goals.write","calendar.read","calendar.write","research.read","research.execute","professor.chat","professor.actions","memory.read","memory.write","reports.read"]',
 usage_limits jsonb not null default '{"chat":1000,"research":50,"estimated_tokens":500000000,"storage_bytes":50000000,"jobs":250}',
 notes text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_login_at timestamptz,
 check ((account_type = 'ADMIN') = (id = 'owner'))
);
create unique index if not exists hb_one_admin on public.hb_accounts(account_type) where account_type='ADMIN';
create unique index if not exists hb_one_demo on public.hb_accounts(account_type) where account_type='DEMO';
create or replace function public.hb_valid_limits(limits jsonb) returns boolean
language sql immutable set search_path='' as $$
 select jsonb_typeof(limits)='object' and limits ?& array['chat','research','estimated_tokens','storage_bytes','jobs']
 and not exists(select 1 from jsonb_each(limits) x where x.key not in ('chat','research','estimated_tokens','storage_bytes','jobs')
 or jsonb_typeof(x.value)<>'number' or x.value::text !~ '^[0-9]{1,10}$' or (x.value::text)::numeric>1000000000)
$$;
create or replace function public.hb_valid_permissions(permissions jsonb) returns boolean
language sql immutable set search_path='' as $$
 select jsonb_typeof(permissions)='array' and not exists(select 1 from jsonb_array_elements_text(permissions) p
 where p not in ('goals.read','goals.write','calendar.read','calendar.write','research.read','research.execute','professor.chat','professor.actions','memory.read','memory.write','reports.read'))
$$;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='hb_account_limits_valid') then alter table public.hb_accounts add constraint hb_account_limits_valid check(public.hb_valid_limits(usage_limits)); end if;
 if not exists(select 1 from pg_constraint where conname='hb_account_permissions_valid') then alter table public.hb_accounts add constraint hb_account_permissions_valid check(public.hb_valid_permissions(permissions)); end if;
end $$;
do $$ begin
 if not exists(select 1 from public.heisenberg_state where account_id='owner') then raise exception 'Existing owner mapping missing; migration aborted'; end if;
end $$;
insert into public.hb_accounts(id,display_name,account_type) values('owner','Owner','ADMIN') on conflict(id) do nothing;
do $$ begin
 if exists(select 1 from public.heisenberg_state s left join public.hb_accounts a on a.id=s.account_id where a.id is null) then
   raise exception 'Unmapped existing account rows; explicit ownership mapping required';
 end if;
end $$;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='hb_state_account_fk') then
   alter table public.heisenberg_state add constraint hb_state_account_fk foreign key(account_id) references public.hb_accounts(id);
 end if;
end $$;
create table if not exists public.hb_credentials (
 id uuid primary key default gen_random_uuid(), account_id text not null references public.hb_accounts(id),
 lookup_digest text not null unique check(length(lookup_digest)=64), password_hash text not null check(length(password_hash)=128),
 salt text not null check(length(salt)>=32), algorithm text not null check(algorithm='scrypt-n32768-r8-p1'),
 version integer not null, created_at timestamptz not null default now(), rotated_at timestamptz, revoked_at timestamptz
);
create unique index if not exists hb_one_live_credential on public.hb_credentials(account_id) where revoked_at is null;
create table if not exists public.hb_sessions (
 id uuid primary key, account_id text not null references public.hb_accounts(id), token_digest text not null check(length(token_digest)=64),
 credential_version integer not null, expires_at timestamptz not null default now()+interval '30 days',
 created_at timestamptz not null default now(), revoked_at timestamptz
);
create index if not exists hb_sessions_account on public.hb_sessions(account_id);
create table if not exists public.hb_usage (
 account_id text not null references public.hb_accounts(id), period text not null,
 chat bigint not null default 0, research bigint not null default 0, estimated_tokens bigint not null default 0,
 primary key(account_id,period)
);
create table if not exists public.hb_admin_confirmations (
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.hb_sessions(id),
 operation text not null, target text, payload jsonb not null, target_version integer, target_revision bigint,
 expires_at timestamptz not null default now()+interval '10 minutes', consumed_at timestamptz, result jsonb
);
create table if not exists public.hb_admin_audit (
 id uuid primary key default gen_random_uuid(), actor_id text not null references public.hb_accounts(id),
 target_id text references public.hb_accounts(id), operation text not null, created_at timestamptz not null default now()
);
create table if not exists public.hb_account_security (
 id uuid primary key default gen_random_uuid(), account_id text references public.hb_accounts(id),
 event text not null check(event in ('login','step_up')), result text not null check(result in ('success','failed')),
 created_at timestamptz not null default now()
);
-- No client or service-role direct table access. Only narrowly scoped procedures.
do $$ declare t text; begin
 foreach t in array array['hb_accounts','hb_credentials','hb_sessions','hb_usage','hb_admin_confirmations','hb_admin_audit','hb_account_security','hb_migration_audit','heisenberg_state'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public, anon, authenticated, service_role',t);
 end loop;
end $$;

create or replace function public.hb_session(p_session uuid,p_digest text) returns jsonb
language sql security definer set search_path='' as $$
 select to_jsonb(a) from public.hb_sessions s join public.hb_accounts a on a.id=s.account_id
 where s.id=p_session and s.token_digest=p_digest and s.revoked_at is null and s.expires_at>now()
 and a.status='active' and a.credential_version=s.credential_version
$$;
create or replace function public.hb_lookup_credential(p_lookup text) returns jsonb
language sql security definer set search_path='' as $$
 select to_jsonb(c) from public.hb_credentials c join public.hb_accounts a on a.id=c.account_id
 where c.lookup_digest=p_lookup and c.revoked_at is null and a.status='active' and c.version=a.credential_version
$$;
create or replace function public.hb_login(p_credential uuid,p_legacy boolean,p_expected_version integer,p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.hb_accounts; c public.hb_credentials;
begin
 if p_legacy then select * into a from public.hb_accounts where id='owner' and account_type='ADMIN' for update;
 else
  select * into c from public.hb_credentials where id=p_credential and revoked_at is null;
  if not found or c.version<>p_expected_version then return null; end if;
  select * into a from public.hb_accounts where id=c.account_id for update;
  if a.credential_version<>c.version then return null; end if;
 end if;
 if a.id is null or a.status<>'active' then return null; end if;
 -- Session retention is bounded without changing the shared demo credential.
 delete from public.hb_admin_confirmations x using public.hb_sessions s where x.session_id=s.id and s.account_id=a.id and s.expires_at<now();
 delete from public.hb_sessions where account_id=a.id and expires_at<now();
 if (select count(*) from public.hb_sessions where account_id=a.id and revoked_at is null)>10000 then raise exception 'Session capacity'; end if;
 insert into public.hb_sessions(id,account_id,token_digest,credential_version) values(p_session,a.id,p_digest,a.credential_version);
 insert into public.hb_account_security(account_id,event,result) values(a.id,'login','success');
 update public.hb_accounts set last_login_at=now() where id=a.id returning * into a;
 return to_jsonb(a);
end $$;
create or replace function public.hb_login_failed() returns boolean
language plpgsql security definer set search_path='' as $$ begin
 delete from public.hb_account_security where created_at<now()-interval '30 days';
 insert into public.hb_account_security(event,result) values('login','failed');
 return true;
end $$;
create or replace function public.hb_step_up_event(p_session uuid,p_digest text,p_result text) returns boolean
language plpgsql security definer set search_path='' as $$ declare a jsonb; begin
 a=public.hb_session(p_session,p_digest); if a is null then return false; end if;
 insert into public.hb_account_security(account_id,event,result) values(a->>'id','step_up',p_result);
 return true;
end $$;
create or replace function public.hb_logout(p_session uuid,p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$ begin
 update public.hb_sessions set revoked_at=now() where id=p_session and token_digest=p_digest;
 return found;
end $$;
create or replace function public.hb_read_state(p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a jsonb; result jsonb;
begin
 a=public.hb_session(p_session,p_digest); if a is null then raise exception 'Unauthorized' using errcode='28000'; end if;
 select jsonb_build_object('revision',revision,'data',data) into result from public.heisenberg_state where account_id=a->>'id';
 if result is null then raise exception 'Workspace missing'; end if;
 return result;
end $$;
create or replace function public.hb_write_state(p_session uuid,p_digest text,expected_revision bigint,new_data jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare a jsonb; lim jsonb; jobs jsonb;
begin
 -- Account row lock serializes writes with suspension, reset and key rotation.
 a=public.hb_session(p_session,p_digest); if a is null then raise exception 'Unauthorized' using errcode='28000'; end if;
 perform 1 from public.hb_accounts where id=a->>'id' for update;
 a=public.hb_session(p_session,p_digest); if a is null then raise exception 'Unauthorized' using errcode='28000'; end if;
 if a->>'account_type'='DEMO' then raise exception 'Demo is read only' using errcode='42501'; end if;
 lim=a->'usage_limits';
 if jsonb_typeof(new_data)<>'object' or octet_length(new_data::text)>(lim->>'storage_bytes')::bigint then raise exception 'Storage quota'; end if;
 select (item->>'value')::jsonb into jobs from jsonb_array_elements(coalesce(new_data->'settings','[]')) item where item->>'key'='heisenberg.autonomy.jobs';
 if jobs is not null and jsonb_array_length(jobs)>(lim->>'jobs')::integer then raise exception 'Job quota'; end if;
 update public.heisenberg_state set data=new_data,revision=revision+1,updated_at=now() where account_id=a->>'id' and revision=expected_revision;
 return found;
end $$;
create or replace function public.hb_reserve_usage(p_session uuid,p_digest text,p_kind text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a jsonb; u public.hb_usage; period_key text=to_char(now() at time zone 'UTC','YYYY-MM'); cost bigint;
begin
 a=public.hb_session(p_session,p_digest); if a is null then raise exception 'Unauthorized' using errcode='28000'; end if;
 perform 1 from public.hb_accounts where id=a->>'id' for update;
 a=public.hb_session(p_session,p_digest);
 if a is null or a->>'account_type'='DEMO' or p_kind not in ('chat','research') then raise exception 'Not permitted' using errcode='42501'; end if;
 if not (a->'permissions' ? (case when p_kind='chat' then 'professor.chat' else 'research.execute' end)) and a->>'account_type'<>'ADMIN' then raise exception 'Not permitted' using errcode='42501'; end if;
 insert into public.hb_usage(account_id,period) values(a->>'id',period_key) on conflict do nothing;
 select * into u from public.hb_usage where account_id=a->>'id' and period=period_key for update;
 cost=case when p_kind='chat' then 405504 else 65536 end;
 if (case when p_kind='chat' then u.chat else u.research end)>=(a->'usage_limits'->>p_kind)::bigint or u.estimated_tokens+cost>(a->'usage_limits'->>'estimated_tokens')::bigint then raise exception 'Quota exceeded' using errcode='P0002'; end if;
 update public.hb_usage set chat=chat+case when p_kind='chat' then 1 else 0 end,
 research=research+case when p_kind='research' then 1 else 0 end,estimated_tokens=estimated_tokens+cost
 where account_id=u.account_id and period=u.period returning * into u;
 return to_jsonb(u);
end $$;
create or replace function public.hb_admin_directory(p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a jsonb; begin
 a=public.hb_session(p_session,p_digest); if a->>'account_type' is distinct from 'ADMIN' then raise exception 'Admin required' using errcode='42501'; end if;
 return jsonb_build_object('accounts',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at),'[]') from public.hb_accounts x),
 'storage',(select coalesce(jsonb_agg(jsonb_build_object('account_id',account_id,'bytes',octet_length(data::text))),'[]') from public.heisenberg_state),
 'usage',(select coalesce(jsonb_agg(to_jsonb(u)),'[]') from public.hb_usage u where period=to_char(now() at time zone 'UTC','YYYY-MM')),
 'audit',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from (select * from public.hb_admin_audit order by created_at desc limit 100) e),
 'security',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from (select * from public.hb_account_security order by created_at desc limit 100) e),
 'period',to_char(now() at time zone 'UTC','YYYY-MM'));
end $$;
create or replace function public.hb_own_usage(p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a jsonb; begin
 a=public.hb_session(p_session,p_digest); if a is null then raise exception 'Unauthorized' using errcode='28000'; end if;
 return (select to_jsonb(u) from public.hb_usage u where account_id=a->>'id' and period=to_char(now() at time zone 'UTC','YYYY-MM'));
end $$;

create or replace function public.hb_admin_prepare(p_session uuid,p_digest text,p_operation text,p_target text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a jsonb; target public.hb_accounts; c public.hb_admin_confirmations; counts jsonb; rev bigint;
begin
 a=public.hb_session(p_session,p_digest); if a->>'account_type' is distinct from 'ADMIN' then raise exception 'Admin required' using errcode='42501'; end if;
 if p_operation not in ('create','update','suspend','reactivate','revoke','rotate','reset','reset_demo') then raise exception 'Invalid operation'; end if;
 if p_operation<>'create' then
  select * into target from public.hb_accounts where id=p_target;
  if not found or target.account_type='ADMIN' and p_operation<>'update' then raise exception 'Sole administrator is protected' using errcode='42501'; end if;
  select revision into rev from public.heisenberg_state where account_id=p_target;
  if p_operation in ('reset','reset_demo') then
   if (p_operation='reset_demo')<>(target.account_type='DEMO') then raise exception 'Wrong reset operation'; end if;
   select jsonb_object_agg(key,case when jsonb_typeof(value)='array' then jsonb_array_length(value) else 0 end) into counts
     from public.heisenberg_state s, lateral jsonb_each(s.data) where s.account_id=p_target;
  end if;
 end if;
 delete from public.hb_admin_confirmations where expires_at<now();
 insert into public.hb_admin_confirmations(session_id,operation,target,payload,target_version,target_revision)
 values(p_session,p_operation,p_target,p_payload,target.credential_version,rev) returning * into c;
 return jsonb_build_object('id',c.id,'expiresAt',c.expires_at,'operation',c.operation,'target',p_target,'counts',counts,
 'consequences','Changes apply only to the selected account. Existing sessions will be revoked. Reset permanently removes its workspace content.');
end $$;

create or replace function public.hb_admin_execute(p_session uuid,p_digest text,p_confirmation uuid,p_exact_target text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a jsonb; c public.hb_admin_confirmations; target public.hb_accounts; payload jsonb; rev bigint; ident text; lim jsonb;
begin
 a=public.hb_session(p_session,p_digest); if a->>'account_type' is distinct from 'ADMIN' then raise exception 'Admin required' using errcode='42501'; end if;
 perform 1 from public.hb_accounts where id='owner' for update;
 a=public.hb_session(p_session,p_digest); if a->>'account_type' is distinct from 'ADMIN' then raise exception 'Admin required' using errcode='42501'; end if;
 select * into c from public.hb_admin_confirmations where id=p_confirmation and session_id=p_session for update;
 if not found or c.expires_at<=now() or c.consumed_at is not null then raise exception 'Stale or consumed confirmation' using errcode='40001'; end if;
 if c.operation<>'create' and p_exact_target is distinct from c.target then raise exception 'Exact target required'; end if;
 payload=c.payload;
 if c.operation='create' then
  if payload->>'account_type' not in ('USER','DEMO') then raise exception 'Invalid account class'; end if;
  insert into public.hb_accounts(display_name,account_type,permissions,usage_limits,notes)
  values(payload->>'display_name',payload->>'account_type',payload->'permissions',payload->'usage_limits',coalesce(payload->>'notes','')) returning * into target;
  insert into public.heisenberg_state(account_id,data) values(target.id,coalesce(payload->'seed','{}'));
 else
  select * into target from public.hb_accounts where id=c.target for update;
  if target.id is null or target.account_type='ADMIN' and c.operation<>'update' or target.credential_version<>c.target_version then raise exception 'Stale account confirmation' using errcode='40001'; end if;
  select revision into rev from public.heisenberg_state where account_id=c.target for update;
  if c.operation in ('reset','reset_demo') and rev<>c.target_revision then raise exception 'Reset scope changed' using errcode='40001'; end if;
  update public.hb_accounts set credential_version=credential_version+1,updated_at=now(),
    status=case when c.operation='suspend' then 'suspended' when c.operation='revoke' then 'revoked' when c.operation in ('reactivate','rotate') then 'active' else status end,
    display_name=coalesce(payload->>'display_name',display_name), permissions=coalesce(payload->'permissions',permissions),
    usage_limits=coalesce(payload->'usage_limits',usage_limits),notes=coalesce(payload->>'notes',notes)
    where id=target.id returning * into target;
  update public.hb_sessions set revoked_at=now() where account_id=target.id and revoked_at is null;
  if c.operation in ('rotate','revoke') then update public.hb_credentials set revoked_at=now(),rotated_at=now() where account_id=target.id and revoked_at is null;
  else update public.hb_credentials set version=target.credential_version where account_id=target.id and revoked_at is null; end if;
  if c.operation in ('reset','reset_demo') then
    update public.heisenberg_state set data=case when c.operation='reset_demo' then payload->'seed' else '{}'::jsonb end,revision=revision+1,updated_at=now() where account_id=target.id;
  end if;
 end if;
 if c.operation in ('create','rotate') then
  insert into public.hb_credentials(account_id,lookup_digest,password_hash,salt,algorithm,version)
  values(target.id,payload->'credential'->>'lookup_digest',payload->'credential'->>'password_hash',payload->'credential'->>'salt',payload->'credential'->>'algorithm',target.credential_version);
 end if;
 insert into public.hb_admin_audit(actor_id,target_id,operation) values(a->>'id',target.id,c.operation);
 update public.hb_admin_confirmations set consumed_at=now(),result=jsonb_build_object('accountId',target.id,'operation',c.operation) where id=c.id;
 return jsonb_build_object('accountId',target.id,'operation',c.operation,'executed',true);
end $$;

-- Retire the owner-hardcoded mutator. Keep function available only to the DB
-- owner for documented rollback, not to the running application service role.
revoke execute on function public.heisenberg_compare_and_swap(bigint,jsonb) from service_role;
do $$ declare f record; begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'hb\_%' escape '\' loop
  execute format('revoke all on function %s from public, anon, authenticated, service_role',f.signature);
  execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end $$;
notify pgrst, 'reload schema';
commit;
