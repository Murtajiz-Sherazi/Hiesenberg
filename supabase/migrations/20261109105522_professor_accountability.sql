-- Additive; apply to isolated staging before production approval. Never enables accounts.
begin;
-- New links get neutral defaults; never rewrite an existing owner's preferences.
alter table public.hb_omni_settings alter column config set default '{"enabled":false,"timezone":"Asia/Dubai","intensity":"balanced","workStart":"09:00","workEnd":"22:00","daysOff":[],"quietStart":"00:00","quietEnd":"08:00","dailyCap":6,"intervalMinutes":120,"priorityGoals":[]}';
create table if not exists public.hb_omni_reviews (
 account_id text primary key references public.hb_accounts(id), last_review_at timestamptz not null
);
alter table public.hb_omni_reviews enable row level security;
revoke all on public.hb_omni_reviews from public,anon,authenticated,service_role;

create or replace function public.hb_omni_job_info(p_session uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 return(select jsonb_build_object('settings',s.config,'threadId',l.thread_id,'chatId',l.chat_id::text,'mirrorAfter',l.mirror_after,'lastInboundAt',l.last_inbound_at,
 'proactiveReceipts',(select coalesce(jsonb_object_agg(message_key,status),'{}') from (select message_key,status from public.hb_omni_outbox where account_id=a->>'id' and proactive order by sequence desc limit 300) receipts))
 from public.hb_telegram_links l join public.hb_omni_settings s on s.account_id=l.account_id where l.account_id=a->>'id');end $$;

create or replace function public.hb_omni_can_send(p_account text,p_proactive boolean) returns boolean
language plpgsql security definer set search_path='' as $$declare cfg jsonb;clock text;today date;begin
 if not exists(select 1 from public.hb_telegram_links l join public.hb_accounts a on a.id=l.account_id where l.account_id=p_account and l.revoked_at is null and a.status='active' and a.account_type='ADMIN' and a.credential_version=l.credential_version) then return false;end if;
 if not p_proactive then return true;end if;
 select config into cfg from public.hb_omni_settings where account_id=p_account;
 if cfg is null or not coalesce((cfg->>'enabled')::boolean,false) or coalesce((cfg->>'dailyCap')::int,0)<=0 or coalesce((cfg->>'pauseUntil')::timestamptz,'-infinity')>now() then return false;end if;
 clock=to_char(now() at time zone (cfg->>'timezone'),'HH24:MI');today=(now() at time zone (cfg->>'timezone'))::date;
 if (case when cfg->>'quietStart'<cfg->>'quietEnd' then clock>=cfg->>'quietStart' and clock<cfg->>'quietEnd' else clock>=cfg->>'quietStart' or clock<cfg->>'quietEnd' end) then return false;end if;
 if(select count(distinct message_key) from public.hb_omni_outbox where account_id=p_account and proactive and part=0 and status='delivered' and (delivered_at at time zone (cfg->>'timezone'))::date=today)>=(cfg->>'dailyCap')::int then return false;end if;
 if cfg->'daysOff' @> to_jsonb(array[extract(dow from now() at time zone (cfg->>'timezone'))::int]) then return false;end if;
 if not (case when cfg->>'workStart'<cfg->>'workEnd' then clock>=cfg->>'workStart' and clock<cfg->>'workEnd' else clock>=cfg->>'workStart' or clock<cfg->>'workEnd' end) then return false;end if;
 return true;end $$;

-- Qualify the part column: the previous enqueue function used the same name for its loop variable.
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
  select count(distinct message_key),max(created_at) into cnt,last_at from public.hb_omni_outbox where account_id=a->>'id' and proactive and hb_omni_outbox.part=0 and (created_at at time zone (cfg->>'timezone'))::date=today;
  select max(created_at) into last_at from public.hb_omni_outbox where account_id=a->>'id' and proactive;
  if cnt>=(cfg->>'dailyCap')::int or last_at>now()-make_interval(mins=>(cfg->>'intervalMinutes')::int) then return false;end if;
 end if;
 for part in select jsonb_array_elements_text(p_parts) loop
  if length(part) not between 1 and 3900 then raise exception 'Invalid delivery part';end if;
  insert into public.hb_omni_outbox(account_id,message_key,part,text,proactive) values(a->>'id',p_key,ix,part,p_proactive);ix=ix+1;
 end loop;return true;end $$;

create or replace function public.hb_omni_review_allowed(p_account text) returns boolean
language plpgsql security definer set search_path='' as $$declare cfg jsonb;clock text;day int;begin
 if not public.hb_omni_can_send(p_account,true) then return false;end if;
 select config into cfg from public.hb_omni_settings where account_id=p_account;
 clock=to_char(now() at time zone (cfg->>'timezone'),'HH24:MI');
 day=extract(dow from now() at time zone (cfg->>'timezone'))::int;
 if cfg->'daysOff' @> to_jsonb(array[day]) then return false;end if;
 if not (case when cfg->>'workStart'<cfg->>'workEnd' then clock>=cfg->>'workStart' and clock<cfg->>'workEnd' else clock>=cfg->>'workStart' or clock<cfg->>'workEnd' end) then return false;end if;
 -- No stale pending question, failed delivery, or unknown delivery may spawn another nudge.
 if exists(select 1 from public.hb_omni_outbox where account_id=p_account and proactive and status in ('queued','sending','uncertain')) then return false;end if;
 if exists(select 1 from public.hb_omni_outbox where account_id=p_account and proactive and created_at>now()-make_interval(mins=>greatest(120,(cfg->>'intervalMinutes')::int))) then return false;end if;
 return true;end $$;

create or replace function public.hb_omni_review_reserve(p_session uuid,p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$declare a jsonb;begin
 a=public.hb_cloud_account(p_session,p_digest);if a is null then raise exception 'Unauthorized' using errcode='28000';end if;
 if not public.hb_omni_review_allowed(a->>'id') then return false;end if;
 insert into public.hb_omni_reviews(account_id,last_review_at) values(a->>'id',now())
 on conflict(account_id) do update set last_review_at=now() where hb_omni_reviews.last_review_at<=now()-interval '1 hour';
 return found;end $$;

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
 if t is null or jsonb_array_length(t->'messages')>=300 or exists(select 1 from jsonb_array_elements(t->'messages') m where m->>'status'='pending' or m->>'id'=p_message->>'id') then return false;end if;
 if not public.hb_omni_enqueue(p_session,p_digest,'review:'||p_session::text,jsonb_build_array('Professor'||E'\n\n'||(p_message->>'content')),true) then return false;end if;
 t=jsonb_set(jsonb_set(t,'{messages}',(t->'messages')||jsonb_build_array(p_message)),'{updatedAt}',to_jsonb(now()::text));
 s.data=jsonb_set(s.data,array['settings',idx::text,'value'],to_jsonb(t::text));
 if octet_length(s.data::text)>(a->'usage_limits'->>'storage_bytes')::bigint then raise exception 'Storage quota';end if;
 update public.heisenberg_state set data=s.data,revision=revision+1,updated_at=now() where account_id=a->>'id';
 return true;end $$;

-- Cancel questions queued before a reply or changed plan. Reactive replies are unaffected.
-- Cancellation uses the append's message ID rather than timestamp formatting.
create or replace function public.hb_omni_cancel_stale() returns trigger
language plpgsql security definer set search_path='' as $$begin
 update public.hb_omni_outbox o set status='dead',last_error='Superseded by new conversation or workspace evidence.'
 where o.account_id=new.account_id and o.proactive and o.status='queued' and not exists(
  select 1 from jsonb_array_elements(new.data->'settings') r where r->>'key' like 'private.chat.%'
  and exists(select 1 from jsonb_array_elements((r->>'value')::jsonb->'messages') m where m->>'id'=o.message_key)
  and not exists(select 1 from jsonb_array_elements(old.data->'settings') prior where prior->>'key'=r->>'key' and exists(select 1 from jsonb_array_elements((prior->>'value')::jsonb->'messages') m where m->>'id'=o.message_key))
 );return new;end $$;
create or replace trigger hb_omni_cancel_stale after update of data on public.heisenberg_state for each row execute function public.hb_omni_cancel_stale();

do $$declare f record;begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('hb_omni_review_allowed','hb_omni_review_reserve','hb_omni_review_commit','hb_omni_cancel_stale') loop
 execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);execute format('grant execute on function %s to service_role',f.signature);
 end loop;end $$;
notify pgrst,'reload schema';
commit;
