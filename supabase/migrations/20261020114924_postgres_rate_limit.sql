begin;
create table if not exists public.hb_rate_limits (
 bucket_key text primary key,
 attempts integer not null check (attempts >= 0),
 expires_at timestamptz not null
);
create index if not exists hb_rate_limits_expiry on public.hb_rate_limits(expires_at);
alter table public.hb_rate_limits enable row level security;
revoke all on public.hb_rate_limits from public, anon, authenticated, service_role;

-- Only the trusted server supplies hashed dimensions and policy limits.
-- Lock keys in deterministic order to serialize concurrent Vercel instances.
create or replace function public.hb_rate_limit(p_keys text[], p_limits integer[], p_window_seconds integer)
returns integer language plpgsql security definer set search_path='' as $$
declare r record; v_attempts integer; v_expiry timestamptz; v_now timestamptz; v_retry integer := 0;
begin
 if coalesce(cardinality(p_keys),0) not between 1 and 4
 or cardinality(p_limits) is distinct from cardinality(p_keys)
 or p_window_seconds is null or p_window_seconds not in (60,900)
 or exists(select 1 from unnest(p_keys,p_limits) x(k,l) where k is null or length(k) not between 1 and 200 or l is null or l not between 1 and 1000)
 or (select count(distinct k) from unnest(p_keys) x(k)) <> cardinality(p_keys)
 then raise exception 'Invalid rate limit policy' using errcode='22023'; end if;

 for r in select k,l from unnest(p_keys,p_limits) x(k,l) order by k loop
  insert into public.hb_rate_limits(bucket_key,attempts,expires_at)
  values(r.k,0,clock_timestamp()+make_interval(secs=>p_window_seconds))
  on conflict(bucket_key) do nothing;
  select attempts,expires_at into v_attempts,v_expiry from public.hb_rate_limits where bucket_key=r.k for update;
  v_now := clock_timestamp();
  if v_expiry <= v_now then
   v_attempts := 0; v_expiry := v_now+make_interval(secs=>p_window_seconds);
  end if;
  v_attempts := least(v_attempts+1,1001);
  update public.hb_rate_limits set attempts=v_attempts,expires_at=v_expiry where bucket_key=r.k;
  if v_attempts > r.l then
   v_retry := greatest(v_retry,1,ceil(extract(epoch from v_expiry-v_now))::integer);
  end if;
 end loop;
 -- Cleanup after counter locks; skip other requests' locks to avoid deadlocks.
 delete from public.hb_rate_limits where bucket_key in (
  select bucket_key from public.hb_rate_limits where expires_at <= clock_timestamp()
  order by expires_at limit 100 for update skip locked
 );
 return v_retry;
end $$;
revoke all on function public.hb_rate_limit(text[],integer[],integer) from public,anon,authenticated;
grant execute on function public.hb_rate_limit(text[],integer[],integer) to service_role;
notify pgrst,'reload schema';
commit;
