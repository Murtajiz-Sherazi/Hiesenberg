-- Additive, staging first. Human sessions remain separate from narrowly scoped job leases.
begin;
create table if not exists public.hb_omni_runtime(singleton boolean primary key default true check(singleton),worker_digest text not null check(worker_digest ~ '^[a-f0-9]{64}$'));
create table if not exists public.hb_omni_settings(
 account_id text primary key references public.hb_accounts(id),
 config jsonb not null default '{"enabled":false,"timezone":"Asia/Dubai","intensity":"balanced","workStart":"09:00","workEnd":"22:00","daysOff":[2],"quietStart":"00:00","quietEnd":"08:00","dailyCap":6,"intervalMinutes":90,"priorityGoals":[]}',
 updated_at timestamptz not null default now()
);
create table if not exists public.hb_telegram_codes(
 code_digest text primary key check(code_digest ~ '^[a-f0-9]{64}$'), account_id text not null references public.hb_accounts(id),
 thread_id uuid not null,credential_version integer not null,expires_at timestamptz not null default now()+interval '10 minutes',consumed_at timestamptz
);
create table if not exists public.hb_telegram_links(
 account_id text primary key references public.hb_accounts(id),chat_id bigint not null unique,user_id bigint not null unique,
 thread_id uuid not null,credential_version integer not null,linked_at timestamptz not null default now(),revoked_at timestamptz,
 mirror_after timestamptz not null default now(),last_inbound_at timestamptz
);
create table if not exists public.hb_omni_updates(update_id bigint primary key,created_at timestamptz not null default now());
create table if not exists public.hb_omni_jobs(
 id uuid primary key default gen_random_uuid(),account_id text not null references public.hb_accounts(id),kind text not null check(kind in ('inbound','sync','review')),
 dedupe text not null,payload jsonb not null default '{}',status text not null default 'queued' check(status in ('queued','running','completed','failed','dead')),
 attempts integer not null default 0,next_at timestamptz not null default now(),lease_digest text,lease_until timestamptz,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),last_error text,
 unique(account_id,kind,dedupe)
);
create index if not exists hb_omni_jobs_due on public.hb_omni_jobs(status,next_at);
create table if not exists public.hb_omni_outbox(
 sequence bigint generated always as identity unique,
 id uuid primary key default gen_random_uuid(),account_id text not null references public.hb_accounts(id),message_key text not null,part integer not null,
 text text not null check(length(text) between 1 and 3900),proactive boolean not null default false,
 status text not null default 'queued' check(status in ('queued','sending','delivered','uncertain','dead')),
 attempts integer not null default 0,next_at timestamptz not null default now(),lease_digest text,lease_until timestamptz,
 telegram_message_id bigint,created_at timestamptz not null default now(),delivered_at timestamptz,last_error text,
 unique(account_id,message_key,part)
);
create index if not exists hb_omni_outbox_due on public.hb_omni_outbox(status,next_at);
do $$ declare t text;begin
 foreach t in array array['hb_omni_runtime','hb_omni_settings','hb_telegram_codes','hb_telegram_links','hb_omni_updates','hb_omni_jobs','hb_omni_outbox'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;
create or replace function public.hb_omni_worker(p_digest text) returns boolean
language sql security definer set search_path='' as $$select exists(select 1 from public.hb_omni_runtime where worker_digest=p_digest)$$;
create or replace function public.hb_omni_configure(p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$begin
 if p_digest !~ '^[a-f0-9]{64}$' then raise exception 'Invalid service configuration';end if;
 insert into public.hb_omni_runtime(singleton,worker_digest) values(true,p_digest) on conflict(singleton) do update set worker_digest=excluded.worker_digest;
 return true;end $$;
create or replace function public.hb_omni_settings_get(p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$declare a jsonb;cfg jsonb;ln jsonb;begin
 a=public.hb_session(p_session,p_digest);if a->>'account_type' is distinct from 'ADMIN' then raise exception 'Admin required' using errcode='42501';end if;
 insert into public.hb_omni_settings(account_id) values(a->>'id') on conflict do nothing;
 select config into cfg from public.hb_omni_settings where account_id=a->>'id';
 select jsonb_build_object('linked',revoked_at is null,'threadId',thread_id,'linkedAt',linked_at) into ln from public.hb_telegram_links where account_id=a->>'id';
 return jsonb_build_object('settings',cfg,'telegram',coalesce(ln,'{"linked":false}'),'jobs',(select coalesce(jsonb_agg(x),'[]') from(select id,kind,status,attempts,updated_at,last_error from public.hb_omni_jobs where account_id=a->>'id' order by created_at desc limit 20)x),'deliveries',(select coalesce(jsonb_agg(x),'[]') from(select id,status,attempts,created_at,last_error from public.hb_omni_outbox where account_id=a->>'id' order by created_at desc limit 20)x));
end $$;
create or replace function public.hb_omni_settings_save(p_session uuid,p_digest text,p_config jsonb) returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_session(p_session,p_digest);if a->>'account_type' is distinct from 'ADMIN' then raise exception 'Admin required' using errcode='42501';end if;
 if jsonb_typeof(p_config) is distinct from 'object' or not(p_config ?& array['enabled','timezone','dailyCap','intervalMinutes','quietStart','quietEnd']) or jsonb_typeof(p_config->'enabled') is distinct from 'boolean' or not exists(select 1 from pg_timezone_names where name=p_config->>'timezone')
 or (p_config->>'dailyCap')::int not between 0 and 12 or (p_config->>'intervalMinutes')::int not between 30 and 1440
 or p_config->>'quietStart' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_config->>'quietEnd' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 or p_config->>'quietStart'=p_config->>'quietEnd' then raise exception 'Invalid settings';end if;
 insert into public.hb_omni_settings(account_id,config) values(a->>'id',p_config) on conflict(account_id) do update set config=excluded.config,updated_at=now();return true;
end $$;
create or replace function public.hb_telegram_prepare(p_session uuid,p_digest text,p_code_digest text,p_thread uuid) returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_session(p_session,p_digest);if a->>'account_type' is distinct from 'ADMIN' then raise exception 'Admin required' using errcode='42501';end if;
 if p_code_digest !~ '^[a-f0-9]{64}$' or not exists(select 1 from public.heisenberg_state s,jsonb_array_elements(coalesce(s.data->'settings','[]')) r where s.account_id=a->>'id' and r->>'key'='private.chat.'||p_thread::text) then raise exception 'Invalid conversation';end if;
 update public.hb_telegram_codes set consumed_at=now() where account_id=a->>'id' and consumed_at is null;
 insert into public.hb_telegram_codes(code_digest,account_id,thread_id,credential_version) values(p_code_digest,a->>'id',p_thread,(a->>'credential_version')::int);return true;
end $$;
create or replace function public.hb_telegram_receive(p_update bigint,p_user bigint,p_chat bigint,p_text text,p_link_digest text default null) returns jsonb
language plpgsql security definer set search_path='' as $$declare c public.hb_telegram_codes;l public.hb_telegram_links;a public.hb_accounts;begin
 if p_update<0 or p_user<>p_chat or length(p_text) not between 1 and 8000 then return '{"accepted":false}';end if;
 insert into public.hb_omni_updates(update_id) values(p_update) on conflict do nothing;
 if not found then return '{"accepted":true,"duplicate":true}';end if;
 if p_link_digest is not null then
  select * into c from public.hb_telegram_codes where code_digest=p_link_digest and consumed_at is null and expires_at>now() for update;
  if not found then return '{"accepted":false}';end if;
  select * into a from public.hb_accounts where id=c.account_id and account_type='ADMIN' and status='active' and credential_version=c.credential_version for update;
  if not found then return '{"accepted":false}';end if;
  if exists(select 1 from public.hb_telegram_links where (chat_id=p_chat or user_id=p_user) and account_id<>a.id) then return '{"accepted":false}';end if;
  insert into public.hb_telegram_links(account_id,chat_id,user_id,thread_id,credential_version) values(a.id,p_chat,p_user,c.thread_id,a.credential_version)
  on conflict(account_id) do update set chat_id=excluded.chat_id,user_id=excluded.user_id,thread_id=excluded.thread_id,credential_version=excluded.credential_version,linked_at=now(),mirror_after=now(),revoked_at=null;
  update public.hb_telegram_codes set consumed_at=now() where code_digest=p_link_digest;
  insert into public.hb_omni_settings(account_id) values(a.id) on conflict do nothing;
  insert into public.hb_omni_outbox(account_id,message_key,part,text) values(a.id,'link:'||p_update,0,'Professor is linked to your selected Heisenberg conversation. Accountability remains off until you enable it. Never send your Golden Key here.');
  return '{"accepted":true,"linked":true}';
 end if;
 select lnk.* into l from public.hb_telegram_links lnk join public.hb_accounts acct on acct.id=lnk.account_id where lnk.chat_id=p_chat and lnk.user_id=p_user and lnk.revoked_at is null and acct.status='active' and acct.credential_version=lnk.credential_version and acct.account_type='ADMIN' for update of lnk;
 if not found then return '{"accepted":false}';end if;
 if p_text='/unlink' then update public.hb_telegram_links set revoked_at=now() where account_id=l.account_id;return '{"accepted":true,"unlinked":true}';end if;
 if p_text='/pause' then update public.hb_omni_settings set config=jsonb_set(config,'{enabled}','false'),updated_at=now() where account_id=l.account_id;
 elsif p_text='/snooze' then update public.hb_omni_settings set config=jsonb_set(config,'{pauseUntil}',to_jsonb((now()+interval '2 hours')::text)),updated_at=now() where account_id=l.account_id;
 elsif p_text='/resume' then update public.hb_omni_settings set config=(jsonb_set(config,'{enabled}','true')-'pauseUntil'),updated_at=now() where account_id=l.account_id;
 else
  if (select count(*) from public.hb_omni_jobs where account_id=l.account_id and kind='inbound' and created_at>now()-interval '1 minute')>=10 then return '{"accepted":false,"limited":true}';end if;
  if(select count(*) from public.hb_omni_jobs where account_id=l.account_id and status in ('queued','running','failed'))>=100 then return '{"accepted":false,"limited":true}';end if;
  insert into public.hb_omni_jobs(account_id,kind,dedupe,payload) values(l.account_id,'inbound',p_update::text,jsonb_build_object('threadId',l.thread_id,'message',p_text));
 end if;
 update public.hb_telegram_links set last_inbound_at=now() where account_id=l.account_id;
 return '{"accepted":true}';end $$;
create or replace function public.hb_telegram_unlink(p_session uuid,p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_session(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 update public.hb_telegram_links set revoked_at=now() where account_id=a->>'id';
 update public.hb_omni_settings set config=jsonb_set(config,'{enabled}','false') where account_id=a->>'id';
 update public.hb_telegram_codes set consumed_at=now() where account_id=a->>'id' and consumed_at is null;return true;end $$;
create or replace function public.hb_omni_tick(p_worker text) returns boolean
language plpgsql security definer set search_path='' as $$begin
 if not public.hb_omni_worker(p_worker) then raise exception 'Unauthorized' using errcode='28000';end if;
 insert into public.hb_omni_jobs(account_id,kind,dedupe,payload)
 select l.account_id,k.kind,to_char(now() at time zone 'UTC','YYYY-MM-DD-HH24-MI'),jsonb_build_object('threadId',l.thread_id)
 from public.hb_telegram_links l join public.hb_accounts acct on acct.id=l.account_id cross join(values('sync'))k(kind)
 where l.revoked_at is null and acct.status='active' and acct.account_type='ADMIN' and acct.credential_version=l.credential_version
 and (select count(*) from public.hb_omni_jobs where account_id=l.account_id and status in ('queued','running','failed'))<100 on conflict do nothing;
 -- An expired outbound lease is ambiguous; never silently retry an uncertain Telegram send.
 update public.hb_omni_outbox set status='uncertain',last_error='Delivery lease expired; review before retrying.' where status='sending' and lease_until<now();
 update public.hb_omni_jobs set status='dead',last_error='Attempt limit reached' where attempts>=5 and status in ('queued','failed') or status='running' and lease_until<now() and attempts>=5;
 delete from public.hb_omni_updates where created_at<now()-interval '30 days';
 delete from public.hb_omni_jobs where status='completed' and updated_at<now()-interval '14 days';
 -- Keep delivery deduplication receipts: deleting them would resend old mirrored history.
 return true;end $$;
create or replace function public.hb_omni_claim(p_worker text,p_lease text) returns jsonb
language plpgsql security definer set search_path='' as $$declare j public.hb_omni_jobs;a public.hb_accounts;begin
 if not public.hb_omni_worker(p_worker) or p_lease !~ '^[a-f0-9]{64}$' then raise exception 'Unauthorized' using errcode='28000';end if;
 select job.* into j from public.hb_omni_jobs job join public.hb_telegram_links l on l.account_id=job.account_id join public.hb_accounts acct on acct.id=l.account_id
 where l.revoked_at is null and acct.status='active' and acct.account_type='ADMIN' and acct.credential_version=l.credential_version and job.attempts<5
 and ((job.status in ('queued','failed') and job.next_at<=now()) or job.status='running' and job.lease_until<now())
 and not exists(select 1 from public.hb_omni_jobs other where other.account_id=job.account_id and other.status='running' and other.lease_until>now())
 order by case job.kind when 'inbound' then 0 when 'sync' then 1 else 2 end,job.created_at for update of job skip locked limit 1;
 if not found then return null;end if;
 perform 1 from public.hb_accounts where id=j.account_id for update;
 if exists(select 1 from public.hb_omni_jobs other where other.account_id=j.account_id and other.id<>j.id and other.status='running' and other.lease_until>now()) then return null;end if;
 update public.hb_omni_jobs set status='running',attempts=attempts+1,lease_digest=p_lease,lease_until=now()+interval '2 minutes',updated_at=now() where id=j.id returning * into j;
 select * into a from public.hb_accounts where id=j.account_id;
 return jsonb_build_object('job',to_jsonb(j)-'lease_digest','account',to_jsonb(a)-'notes');end $$;
create or replace function public.hb_cloud_account(p_session uuid,p_digest text) returns jsonb
language sql security definer set search_path='' as $$
 select to_jsonb(acct)-'notes' from public.hb_omni_jobs j join public.hb_telegram_links l on l.account_id=j.account_id join public.hb_accounts acct on acct.id=j.account_id
 where j.id=p_session and j.lease_digest=p_digest and j.status='running' and j.lease_until>now() and l.revoked_at is null and acct.status='active' and acct.account_type='ADMIN' and acct.credential_version=l.credential_version
$$;
create or replace function public.hb_cloud_read_state(p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 return(select jsonb_build_object('revision',revision,'data',data) from public.heisenberg_state where account_id=a->>'id');end $$;
create or replace function public.hb_cloud_write_state(p_session uuid,p_digest text,expected_revision bigint,new_data jsonb) returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 perform 1 from public.hb_accounts where id=a->>'id' for update;
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 if jsonb_typeof(new_data)<>'object' or octet_length(new_data::text)>(a->'usage_limits'->>'storage_bytes')::bigint then raise exception 'Storage quota';end if;
 update public.heisenberg_state set data=new_data,revision=revision+1,updated_at=now() where account_id=a->>'id' and revision=expected_revision;return found;end $$;
create or replace function public.hb_cloud_reserve_usage(p_session uuid,p_digest text,p_kind text) returns jsonb
language plpgsql security definer set search_path='' as $$declare a jsonb;u public.hb_usage;period_key text=to_char(now() at time zone 'UTC','YYYY-MM');cost bigint;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 perform 1 from public.hb_accounts where id=a->>'id' for update;a=public.hb_cloud_account(p_session,p_digest);
 if a is null or p_kind not in ('chat','research') then raise exception 'Unauthorized' using errcode='28000';end if;
 insert into public.hb_usage(account_id,period) values(a->>'id',period_key) on conflict do nothing;
 select * into u from public.hb_usage where account_id=a->>'id' and period=period_key for update;
 cost=case when p_kind='chat' then 405504 else 65536 end;
 if(case when p_kind='chat' then u.chat else u.research end)>=(a->'usage_limits'->>p_kind)::bigint or u.estimated_tokens+cost>(a->'usage_limits'->>'estimated_tokens')::bigint then raise exception 'Quota exceeded' using errcode='P0002';end if;
 update public.hb_usage set chat=chat+case when p_kind='chat' then 1 else 0 end,research=research+case when p_kind='research' then 1 else 0 end,estimated_tokens=estimated_tokens+cost where account_id=u.account_id and period=u.period returning * into u;return to_jsonb(u);end $$;
create or replace function public.hb_omni_finish(p_session uuid,p_digest text,p_success boolean) returns boolean
language plpgsql security definer set search_path='' as $$begin
 if public.hb_cloud_account(p_session,p_digest) is null then raise exception 'Unauthorized' using errcode='28000';end if;
 update public.hb_omni_jobs set status=case when p_success then 'completed' when attempts>=5 then 'dead' else 'failed' end,last_error=case when p_success then null else 'Processing failed; retry is bounded.' end,next_at=now()+interval '1 minute'*least(30,power(2,attempts)::int),lease_until=null,updated_at=now() where id=p_session;return true;end $$;
create or replace function public.hb_omni_can_send(p_account text,p_proactive boolean) returns boolean
language plpgsql security definer set search_path='' as $$declare cfg jsonb;clock text;today date;begin
 if not exists(select 1 from public.hb_telegram_links l join public.hb_accounts a on a.id=l.account_id where l.account_id=p_account and l.revoked_at is null and a.status='active' and a.account_type='ADMIN' and a.credential_version=l.credential_version) then return false;end if;
 if not p_proactive then return true;end if;
 select config into cfg from public.hb_omni_settings where account_id=p_account;
 if cfg is null or not coalesce((cfg->>'enabled')::boolean,false) or coalesce((cfg->>'dailyCap')::int,0)<=0 or coalesce((cfg->>'pauseUntil')::timestamptz,'-infinity')>now() then return false;end if;
 clock=to_char(now() at time zone (cfg->>'timezone'),'HH24:MI');today=(now() at time zone (cfg->>'timezone'))::date;
 if (case when cfg->>'quietStart'<cfg->>'quietEnd' then clock>=cfg->>'quietStart' and clock<cfg->>'quietEnd' else clock>=cfg->>'quietStart' or clock<cfg->>'quietEnd' end) then return false;end if;
 if(select count(distinct message_key) from public.hb_omni_outbox where account_id=p_account and proactive and part=0 and status='delivered' and (delivered_at at time zone (cfg->>'timezone'))::date=today)>=(cfg->>'dailyCap')::int then return false;end if;
 return true;end $$;
create or replace function public.hb_omni_job_info(p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 return(select jsonb_build_object('settings',s.config,'threadId',l.thread_id,'chatId',l.chat_id::text,'mirrorAfter',l.mirror_after,'lastInboundAt',l.last_inbound_at) from public.hb_telegram_links l join public.hb_omni_settings s on s.account_id=l.account_id where l.account_id=a->>'id');end $$;
create or replace function public.hb_omni_enqueue(p_session uuid,p_digest text,p_key text,p_parts jsonb,p_proactive boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;cfg jsonb;part text;ix int=0;cnt int;last_at timestamptz;today date;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 if length(p_key) not between 1 and 240 or jsonb_typeof(p_parts)<>'array' or jsonb_array_length(p_parts) not between 1 and 20 or p_proactive and jsonb_array_length(p_parts)>1 then raise exception 'Invalid delivery';end if;
 perform 1 from public.hb_omni_settings where account_id=a->>'id' for update;
 if exists(select 1 from public.hb_omni_outbox where account_id=a->>'id' and message_key=p_key) then return false;end if;
 if not public.hb_omni_can_send(a->>'id',p_proactive) then return false;end if;
 if(select count(*) from public.hb_omni_outbox where account_id=a->>'id' and status in ('queued','sending'))>=200 then raise exception 'Delivery capacity';end if;
 if p_proactive then
  select config into cfg from public.hb_omni_settings where account_id=a->>'id';today=(now() at time zone (cfg->>'timezone'))::date;
  select count(distinct message_key),max(created_at) into cnt,last_at from public.hb_omni_outbox where account_id=a->>'id' and proactive and part=0 and (created_at at time zone (cfg->>'timezone'))::date=today;
  if cnt>=(cfg->>'dailyCap')::int or last_at>now()-make_interval(mins=>(cfg->>'intervalMinutes')::int) then return false;end if;
 end if;
 for part in select jsonb_array_elements_text(p_parts) loop
  if length(part) not between 1 and 3900 then raise exception 'Invalid delivery part';end if;
  insert into public.hb_omni_outbox(account_id,message_key,part,text,proactive) values(a->>'id',p_key,ix,part,p_proactive);ix=ix+1;
 end loop;return true;end $$;
create or replace function public.hb_omni_delivery_claim(p_worker text,p_lease text) returns jsonb
language plpgsql security definer set search_path='' as $$declare o public.hb_omni_outbox;chat bigint;begin
 if not public.hb_omni_worker(p_worker) or p_lease !~ '^[a-f0-9]{64}$' then raise exception 'Unauthorized' using errcode='28000';end if;
 select item.* into o from public.hb_omni_outbox item where item.status='queued' and item.next_at<=now() and item.attempts<5
 and public.hb_omni_can_send(item.account_id,item.proactive)
 and not exists(select 1 from public.hb_omni_outbox older where older.account_id=item.account_id and older.sequence<item.sequence and older.status in ('queued','sending') and public.hb_omni_can_send(older.account_id,older.proactive))
 and not exists(select 1 from public.hb_omni_outbox prior where prior.account_id=item.account_id and prior.message_key=item.message_key and prior.part<item.part and prior.status<>'delivered')
 order by item.sequence for update skip locked limit 1;
 if not found then return null;end if;
 perform 1 from public.hb_telegram_links where account_id=o.account_id for update;
 if not public.hb_omni_can_send(o.account_id,o.proactive) or exists(select 1 from public.hb_omni_outbox sending where sending.account_id=o.account_id and sending.status='sending' and sending.lease_until>now()) then return null;end if;
 update public.hb_omni_outbox set status='sending',attempts=attempts+1,lease_digest=p_lease,lease_until=now()+interval '30 seconds' where id=o.id returning * into o;
 select chat_id into chat from public.hb_telegram_links where account_id=o.account_id;
 return jsonb_build_object('id',o.id,'chatId',chat::text,'text',o.text,'attempt',o.attempts);end $$;
create or replace function public.hb_omni_delivery_finish(p_worker text,p_id uuid,p_lease text,p_outcome text,p_message_id bigint default null,p_retry_seconds integer default 60) returns boolean
language plpgsql security definer set search_path='' as $$declare o public.hb_omni_outbox;begin
 if not public.hb_omni_worker(p_worker) or p_outcome not in ('delivered','retry','uncertain','dead') then raise exception 'Unauthorized' using errcode='28000';end if;
 select * into o from public.hb_omni_outbox where id=p_id and lease_digest=p_lease and status='sending' and lease_until>now() for update;
 if not found then return false;end if;
 if p_outcome='delivered' and (p_message_id is null or p_message_id<=0) then raise exception 'Invalid delivery receipt';end if;
 update public.hb_omni_outbox set status=case when p_outcome='retry' and attempts<5 then 'queued' when p_outcome='retry' then 'dead' else p_outcome end,telegram_message_id=p_message_id,delivered_at=case when p_outcome='delivered' then now() else null end,next_at=now()+make_interval(secs=>greatest(1,least(3600,p_retry_seconds))),lease_until=null,last_error=case when p_outcome='delivered' then null when p_outcome='uncertain' then 'Delivery uncertain; review before retry.' else 'Delivery refused; bounded recovery.' end where id=p_id;return true;end $$;
do $$declare f record;begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'hb_omni_%' or p.proname like 'hb_cloud_%' or p.proname like 'hb_telegram_%') loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
