-- Shaira's Paluwagan and Benta Slot: database schema
-- Every record of the app (people, groups, slots, contributions, payments,
-- payouts, sales, ledger, audit, event alerts) is stored as one row in
-- public.records. Saves go through public.apply_changes(), which runs in one
-- transaction and refuses to save when the browser's copy is out of date.
-- Only users listed in public.admins can read or write anything.

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.app_state (
  id smallint primary key default 1 check (id = 1),
  revision bigint not null default 0,
  settings jsonb,
  alert_states jsonb not null default '{}'::jsonb,
  read_notifications jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.app_state (id) values (1) on conflict (id) do nothing;

create table if not exists public.records (
  collection text not null check (collection in
    ('people','groups','slots','contributions','payments','payouts','sales','ledger','audit','eventAlerts')),
  id text not null,
  seq bigint not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists records_seq_idx on public.records (seq);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;

alter table public.admins enable row level security;
alter table public.app_state enable row level security;
alter table public.records enable row level security;

drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "admin reads state" on public.app_state;
create policy "admin reads state" on public.app_state
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "admin reads records" on public.records;
create policy "admin reads records" on public.records
  for select to authenticated using ((select public.is_admin()));

-- No insert/update/delete policies: all writes go through apply_changes().
revoke all on public.records, public.app_state, public.admins from anon;
revoke insert, update, delete on public.records, public.app_state, public.admins from authenticated;
grant select on public.records, public.app_state, public.admins to authenticated;

/*
  p_upserts: [{ "c": collection, "id": text, "data": jsonb }, ...] in insertion order
  p_deletes: [{ "c": collection, "id": text }, ...]
  p_meta:    { "settings"?, "alertStates"?, "readNotifications"? } (only keys that changed)
  Returns the new revision. Raises 'stale_revision' when p_base is not current.
*/
create or replace function public.apply_changes(p_base bigint, p_upserts jsonb, p_deletes jsonb, p_meta jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  cur bigint;
  next_seq bigint;
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select revision into cur from public.app_state where id = 1 for update;
  if cur is distinct from p_base then
    raise exception 'stale_revision' using errcode = 'P0001';
  end if;

  if jsonb_typeof(p_deletes) = 'array' and jsonb_array_length(p_deletes) > 0 then
    delete from public.records r
    using jsonb_array_elements(p_deletes) d
    where r.collection = d->>'c' and r.id = d->>'id';
  end if;

  if jsonb_typeof(p_upserts) = 'array' and jsonb_array_length(p_upserts) > 0 then
    select coalesce(max(seq), 0) into next_seq from public.records;
    insert into public.records (collection, id, seq, data, updated_at)
    select u.value->>'c', u.value->>'id', next_seq + u.ord, u.value->'data', now()
    from jsonb_array_elements(p_upserts) with ordinality as u(value, ord)
    on conflict (collection, id) do update
      set data = excluded.data, updated_at = now();
  end if;

  update public.app_state set
    settings = case when p_meta ? 'settings' then p_meta->'settings' else settings end,
    alert_states = case when p_meta ? 'alertStates' then p_meta->'alertStates' else alert_states end,
    read_notifications = case when p_meta ? 'readNotifications' then p_meta->'readNotifications' else read_notifications end,
    revision = revision + 1,
    updated_at = now()
  where id = 1
  returning revision into cur;

  return cur;
end;
$$;

revoke all on function public.apply_changes(bigint, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.apply_changes(bigint, jsonb, jsonb, jsonb) to authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
