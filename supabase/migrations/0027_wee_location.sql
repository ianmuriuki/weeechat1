-- Wee location sharing: each person chooses to share, the partner of an active Wee link can read it.
begin;

create table if not exists public.wee_locations (
  user_id uuid primary key references auth.users (id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy real,
  updated_at timestamptz not null default now()
);

alter table public.wee_locations enable row level security;

drop policy if exists wee_locations_read on public.wee_locations;
create policy wee_locations_read on public.wee_locations for select to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1 from public.wee_links l
    where l.status = 'active'
      and ((l.user_a = auth.uid() and l.user_b = wee_locations.user_id)
        or (l.user_b = auth.uid() and l.user_a = wee_locations.user_id))
  )
);

revoke all on public.wee_locations from anon, authenticated;
grant select on public.wee_locations to authenticated;

create or replace function public.set_my_location(p_lat double precision, p_lng double precision, p_accuracy real default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Invalid location';
  end if;
  insert into public.wee_locations (user_id, lat, lng, accuracy, updated_at)
  values (auth.uid(), p_lat, p_lng, p_accuracy, now())
  on conflict (user_id) do update
    set lat = excluded.lat, lng = excluded.lng, accuracy = excluded.accuracy, updated_at = now();
end $$;

create or replace function public.stop_sharing_location()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from public.wee_locations where user_id = auth.uid();
end $$;

revoke all on function public.set_my_location(double precision, double precision, real) from public, anon;
revoke all on function public.stop_sharing_location() from public, anon;
grant execute on function public.set_my_location(double precision, double precision, real) to authenticated;
grant execute on function public.stop_sharing_location() to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.wee_locations;
exception when duplicate_object then null; when undefined_object then null; end $$;

commit;

select 'wee_locations ready' as result, (select count(*) from public.wee_locations) as rows;