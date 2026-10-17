-- Execute once in the Supabase SQL editor. Keep the service-role key SERVER-SIDE only.
create table if not exists public.heisenberg_state (
  account_id text primary key,
  revision bigint not null default 0,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.heisenberg_state enable row level security;
-- No anonymous or authenticated client policies: access only via server-side service role.
insert into public.heisenberg_state(account_id, revision, data)
values ('owner', 0, '{}'::jsonb)
on conflict (account_id) do nothing;
create or replace function public.heisenberg_compare_and_swap(expected_revision bigint, new_data jsonb)
returns boolean language plpgsql security invoker set search_path=public as $$
begin
  update public.heisenberg_state
     set data = new_data, revision = revision + 1, updated_at = now()
   where account_id = 'owner' and revision = expected_revision;
  return found;
end;
$$;
revoke all on function public.heisenberg_compare_and_swap(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.heisenberg_compare_and_swap(bigint,jsonb) to service_role;
