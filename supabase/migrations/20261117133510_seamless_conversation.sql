-- Additive recovery and conversation prioritization. Existing history and uncertain receipts remain intact.
begin;
create or replace function public.hb_telegram_receive(p_update bigint,p_user bigint,p_chat bigint,p_text text,p_link_digest text default null) returns jsonb
language plpgsql security definer set search_path='' as $$declare c public.hb_telegram_codes;l public.hb_telegram_links;a public.hb_accounts;j public.hb_omni_jobs;combined text;begin
 if p_update<0 or p_user<>p_chat or length(p_text) not between 1 and 8000 then return '{"accepted":false}';end if;
 perform 1 from public.hb_accounts where id='owner' for update;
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
  -- Serialize ingress with claims. A new turn can supersede stale inference, never a delivery receipt.
  perform 1 from public.hb_accounts where id=l.account_id for update;
  if lower(trim(p_text)) in ('/stop','stop') then
   update public.hb_omni_jobs set status='completed',payload=jsonb_set(payload,'{superseded}','true'),lease_until=null,updated_at=now() where account_id=l.account_id and status in ('queued','failed','running');
   update public.hb_omni_outbox set status='dead',last_error='Cancelled by owner stop command.' where account_id=l.account_id and status='queued' and message_key like 'message:%';
   insert into public.hb_omni_outbox(account_id,message_key,part,text) values(l.account_id,'stop:'||p_update,0,'Stopped. Your saved records are unchanged. Send your next message when you are ready.');
  else
   select * into j from public.hb_omni_jobs where account_id=l.account_id and kind='inbound' and payload->>'threadId'=l.thread_id::text and status in ('queued','running','failed') and created_at>now()-interval '2 minutes' order by created_at desc limit 1 for update;
   combined=case when j.id is not null then (j.payload->>'message')||E'\n\n'||p_text else p_text end;
   if j.id is not null and length(combined)<=8000 then
    if j.status in ('queued','failed') then
     update public.hb_omni_jobs set payload=jsonb_set(payload,'{message}',to_jsonb(combined)),next_at=now()+interval '2 seconds',updated_at=now(),status='queued' where id=j.id;
    else
     update public.hb_omni_jobs set status='completed',payload=jsonb_set(payload,'{superseded}','true'),lease_until=null,updated_at=now() where id=j.id;
     insert into public.hb_omni_jobs(account_id,kind,dedupe,payload,next_at) values(l.account_id,'inbound',p_update::text,jsonb_build_object('threadId',l.thread_id,'message',combined),now()+interval '2 seconds');
    end if;
   else
    insert into public.hb_omni_jobs(account_id,kind,dedupe,payload,next_at) values(l.account_id,'inbound',p_update::text,jsonb_build_object('threadId',l.thread_id,'message',p_text),now()+interval '2 seconds');
   end if;
   -- Conversation preempts background reviews; their lease no longer authorizes writes.
   update public.hb_omni_jobs set status='completed',payload=jsonb_set(payload,'{superseded}','true'),lease_until=null,updated_at=now() where account_id=l.account_id and kind<>'inbound' and status='running';
  end if;
 end if;
 update public.hb_telegram_links set last_inbound_at=now() where account_id=l.account_id;
 return '{"accepted":true}';end $$;
create or replace function public.hb_omni_claim(p_worker text,p_lease text) returns jsonb
language plpgsql security definer set search_path='' as $$declare j public.hb_omni_jobs;a public.hb_accounts;begin
 if not public.hb_omni_worker(p_worker) or p_lease !~ '^[a-f0-9]{64}$' then raise exception 'Unauthorized' using errcode='28000';end if;
 perform 1 from public.hb_accounts where id='owner' for update;
 select job.* into j from public.hb_omni_jobs job join public.hb_telegram_links l on l.account_id=job.account_id join public.hb_accounts acct on acct.id=l.account_id
 where l.revoked_at is null and acct.status='active' and acct.account_type='ADMIN' and acct.credential_version=l.credential_version and job.attempts<5
 and ((job.status in ('queued','failed') and job.next_at<=now()) or job.status='running' and job.lease_until<now())
 and not exists(select 1 from public.hb_omni_jobs other where other.account_id=job.account_id and other.status='running' and other.lease_until>now())
 order by case job.kind when 'inbound' then 0 when 'sync' then 1 else 2 end,job.created_at for update of job skip locked limit 1;
 if not found then return null;end if;
 perform 1 from public.hb_accounts where id=j.account_id for update;
 if exists(select 1 from public.hb_omni_jobs other where other.account_id=j.account_id and other.id<>j.id and other.status='running' and other.lease_until>now()) then return null;end if;
 update public.hb_omni_jobs set status='running',attempts=attempts+1,lease_digest=p_lease,lease_until=now()+interval '45 seconds',updated_at=now() where id=j.id returning * into j;
 select * into a from public.hb_accounts where id=j.account_id;
 return jsonb_build_object('job',to_jsonb(j)-'lease_digest','account',to_jsonb(a)-'notes');end $$;
create or replace function public.hb_omni_finish(p_session uuid,p_digest text,p_success boolean) returns boolean
language plpgsql security definer set search_path='' as $$begin
 if exists(select 1 from public.hb_omni_jobs where id=p_session and lease_digest=p_digest and status='completed' and payload->>'superseded'='true') then return true;end if;
 if public.hb_cloud_account(p_session,p_digest) is null then raise exception 'Unauthorized' using errcode='28000';end if;
 update public.hb_omni_jobs set status=case when p_success then 'completed' when attempts>=5 then 'dead' else 'failed' end,last_error=case when p_success then null else 'Processing failed; retry is bounded.' end,next_at=now()+interval '1 minute'*least(30,power(2,attempts)::int),lease_until=null,updated_at=now() where id=p_session;return true;end $$;
create or replace function public.hb_omni_tick(p_worker text) returns boolean
language plpgsql security definer set search_path='' as $$begin
 if not public.hb_omni_worker(p_worker) then raise exception 'Unauthorized' using errcode='28000';end if;
 update public.hb_omni_jobs set status='completed',payload=jsonb_set(payload,'{superseded}','true'),updated_at=now() where kind='sync' and status in ('queued','failed') and created_at<now()-interval '2 minutes';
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
create or replace function public.hb_omni_review_allowed(p_account text) returns boolean
language plpgsql security definer set search_path='' as $$declare cfg jsonb;clock text;day int;begin
 if not public.hb_omni_can_send(p_account,true) then return false;end if;
 select config into cfg from public.hb_omni_settings where account_id=p_account;
 clock=to_char(now() at time zone (cfg->>'timezone'),'HH24:MI');
 day=extract(dow from now() at time zone (cfg->>'timezone'))::int;
 if cfg->'daysOff' @> to_jsonb(array[day]) then return false;end if;
 if not (case when cfg->>'workStart'<cfg->>'workEnd' then clock>=cfg->>'workStart' and clock<cfg->>'workEnd' else clock>=cfg->>'workStart' or clock<cfg->>'workEnd' end) then return false;end if;
 -- No stale pending question, failed delivery, or unknown delivery may spawn another nudge.
 if exists(select 1 from public.hb_omni_outbox where account_id=p_account and proactive and (status in ('queued','sending') or status='uncertain' and created_at>now()-interval '2 hours')) then return false;end if;
 if exists(select 1 from public.hb_omni_outbox where account_id=p_account and proactive and created_at>now()-make_interval(mins=>greatest(120,(cfg->>'intervalMinutes')::int))) then return false;end if;
 return true;end $$;


create or replace function public.hb_omni_delivery_claim(p_worker text,p_lease text) returns jsonb
language plpgsql security definer set search_path='' as $$declare o public.hb_omni_outbox;chat bigint;begin
 if not public.hb_omni_worker(p_worker) or p_lease !~ '^[a-f0-9]{64}$' then raise exception 'Unauthorized' using errcode='28000';end if;
 perform 1 from public.hb_accounts where id='owner' for update;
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

create or replace function public.hb_omni_review_commit(p_session uuid,p_digest text,p_revision bigint,p_thread uuid,p_message jsonb) returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;s public.heisenberg_state;idx int;t jsonb;cfg jsonb;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 -- Lock ordering matches cloud state writes and link revocation.
 perform 1 from public.hb_accounts where id=a->>'id' for update;
 perform 1 from public.hb_telegram_links where account_id=a->>'id' for update;
 perform 1 from public.hb_omni_settings where account_id=a->>'id' for update;
 a=public.hb_cloud_account(p_session,p_digest);if a is null then return false;end if;
 if not public.hb_omni_review_allowed(a->>'id') or not exists(select 1 from public.hb_telegram_links where account_id=a->>'id' and thread_id=p_thread) then return false;end if;
 if p_message->>'id' is distinct from 'review:'||p_session::text or p_message->>'role' is distinct from 'assistant' or p_message->>'status' is distinct from 'sent' or jsonb_typeof(p_message->'proactive') is distinct from 'object' or length(p_message->>'content') not between 1 and 3500 then raise exception 'Invalid review';end if;
 select * into s from public.heisenberg_state where account_id=a->>'id' for update;
 if s.revision<>p_revision then return false;end if;
 select (ordinality-1)::int,(item->>'value')::jsonb into idx,t from jsonb_array_elements(s.data->'settings') with ordinality as entries(item,ordinality) where item->>'key'='private.chat.'||p_thread::text;
 if t is null or jsonb_array_length(t->'messages')>=1200 or exists(select 1 from jsonb_array_elements(t->'messages') m where m->>'status'='pending' or m->>'id'=p_message->>'id') then return false;end if;
 if not public.hb_omni_enqueue(p_session,p_digest,'review:'||p_session::text,jsonb_build_array('Professor'||E'\n\n'||(p_message->>'content')),true) then return false;end if;
 t=jsonb_set(jsonb_set(t,'{messages}',(t->'messages')||jsonb_build_array(p_message)),'{updatedAt}',to_jsonb(now()::text));
 s.data=jsonb_set(s.data,array['settings',idx::text,'value'],to_jsonb(t::text));
 if octet_length(s.data::text)>(a->'usage_limits'->>'storage_bytes')::bigint then raise exception 'Storage quota';end if;
 update public.heisenberg_state set data=s.data,revision=revision+1,updated_at=now() where account_id=a->>'id';
 return true;end $$;


alter table public.hb_omni_reviews add column if not exists last_outcome text;
alter table public.hb_omni_reviews add column if not exists last_error_code text;
alter table public.hb_omni_jobs add column if not exists metrics jsonb not null default '{}';
create or replace function public.hb_omni_review_result(p_session uuid,p_digest text,p_outcome text,p_code text default null) returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then return false;end if;
 if p_outcome not in ('sent','not_needed','stale','failed') or p_code is not null and p_code !~ '^[a-z0-9_]{1,60}$' then raise exception 'Invalid outcome';end if;
 update public.hb_omni_reviews set last_outcome=p_outcome,last_error_code=p_code,last_review_at=case when p_outcome in ('failed','stale') then now()-interval '55 minutes' else last_review_at end where account_id=a->>'id';return true;end $$;
create or replace function public.hb_omni_mirror(p_session uuid,p_digest text,p_thread uuid,p_messages jsonb,p_through timestamptz,p_metrics jsonb default '{}') returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;m jsonb;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 if jsonb_typeof(p_messages)<>'array' or jsonb_array_length(p_messages)>300 or p_through>now()+interval '1 minute' or not exists(select 1 from public.hb_telegram_links where account_id=a->>'id' and thread_id=p_thread) then raise exception 'Invalid mirror';end if;
 for m in select jsonb_array_elements(p_messages) loop
  perform public.hb_omni_enqueue(p_session,p_digest,m->>'key',m->'parts',false);
 end loop;
 update public.hb_telegram_links set mirror_after=greatest(mirror_after,p_through) where account_id=a->>'id';
 update public.hb_omni_jobs set metrics=p_metrics where id=p_session;return true;end $$;
do $$declare f record;begin for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('hb_telegram_receive','hb_omni_claim','hb_omni_finish','hb_omni_tick','hb_omni_review_allowed','hb_omni_review_result','hb_omni_mirror') loop execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);execute format('grant execute on function %s to service_role',f.signature);end loop;end $$;
notify pgrst,'reload schema';
commit;
