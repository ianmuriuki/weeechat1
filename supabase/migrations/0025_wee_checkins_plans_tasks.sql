-- Check in notes up to 200 characters, plans and tasks that both people mark done, only the creator deletes.
-- Run 0024 first.

-- 1. Check in notes: 60 becomes 200.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.weee_checkins'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%note%'
  loop
    execute format('alter table public.weee_checkins drop constraint %I', c.conname);
  end loop;
end
$$;
alter table public.weee_checkins add constraint weee_checkins_note_len check (char_length(note) <= 200);

create or replace function public.save_checkin(p_conversation uuid, p_day date, p_mood text, p_energy text, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_member(p_conversation) then
    raise exception 'not a member';
  end if;
  insert into public.weee_checkins (conversation_id, user_id, day, mood, energy, note)
  values (p_conversation, auth.uid(), p_day, p_mood, p_energy, left(coalesce(p_note, ''), 200))
  on conflict (conversation_id, user_id, day)
  do update set mood = excluded.mood, energy = excluded.energy, note = excluded.note;
end;
$$;

-- 2. Plans remember when they were completed.
alter table public.weee_plans add column if not exists done_at timestamptz;

-- 3. Who has marked what done. Written only through set_wee_mark.
create table if not exists public.weee_marks (
  item_kind text not null check (item_kind in ('plan', 'task')),
  item_id uuid not null,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_kind, item_id, user_id)
);
create index if not exists weee_marks_conv on public.weee_marks (conversation_id);
alter table public.weee_marks enable row level security;
drop policy if exists weee_marks_select on public.weee_marks;
create policy weee_marks_select on public.weee_marks for select to authenticated
  using (public.is_member(conversation_id));
revoke all on public.weee_marks from anon, authenticated;
grant select on public.weee_marks to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'weee_marks') then
    alter publication supabase_realtime add table public.weee_marks;
  end if;
end
$$;

create or replace function public.cleanup_wee_marks()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.weee_marks where item_kind = tg_argv[0] and item_id = old.id;
  return old;
end;
$$;
revoke all on function public.cleanup_wee_marks() from public, anon, authenticated;
drop trigger if exists weee_plans_cleanup_marks on public.weee_plans;
create trigger weee_plans_cleanup_marks after delete on public.weee_plans
  for each row execute function public.cleanup_wee_marks('plan');
drop trigger if exists weee_tasks_cleanup_marks on public.weee_tasks;
create trigger weee_tasks_cleanup_marks after delete on public.weee_tasks
  for each row execute function public.cleanup_wee_marks('task');

-- Tasks finished before this change keep their finished state and get a mark for whoever finished them.
insert into public.weee_marks (item_kind, item_id, conversation_id, user_id)
select 'task', t.id, t.conversation_id, t.done_by
from public.weee_tasks t
where t.done_at is not null and t.done_by is not null and not t.is_private
on conflict do nothing;

-- 4. Only the creator can delete a plan or a task. Finishing goes through set_wee_mark only.
drop policy if exists weee_plans_delete on public.weee_plans;
create policy weee_plans_delete on public.weee_plans for delete to authenticated
  using (created_by = (select auth.uid()) and public.is_member(conversation_id));
drop policy if exists weee_tasks_delete on public.weee_tasks;
create policy weee_tasks_delete on public.weee_tasks for delete to authenticated
  using (created_by = (select auth.uid()) and public.is_member(conversation_id));
revoke update (done_by, done_at) on public.weee_tasks from authenticated;

-- 5. Mark a plan or a task done for yourself, or take the mark back.
-- It counts as finished once everyone it is for has marked it. The other person is told.
create or replace function public.set_wee_mark(p_kind text, p_item uuid, p_done boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_conv uuid;
  v_creator uuid;
  v_scope text;
  v_title text;
  v_private boolean := false;
  v_partner uuid;
  v_req uuid[];
  v_complete boolean;
begin
  if v_me is null then raise exception 'not signed in'; end if;
  if p_kind = 'plan' then
    select conversation_id, created_by, who, title into v_conv, v_creator, v_scope, v_title
    from public.weee_plans where id = p_item;
  elsif p_kind = 'task' then
    select conversation_id, created_by, assignee, title, is_private into v_conv, v_creator, v_scope, v_title, v_private
    from public.weee_tasks where id = p_item;
  else
    raise exception 'unknown kind';
  end if;
  if v_conv is null then raise exception 'not found'; end if;
  if not public.is_member(v_conv) then raise exception 'not a member'; end if;
  if v_private and v_creator <> v_me then raise exception 'not found'; end if;

  select x.u into v_partner
  from (
    select l.user_a as u from public.wee_links l where l.conversation_id = v_conv and l.status = 'active'
    union
    select l.user_b as u from public.wee_links l where l.conversation_id = v_conv and l.status = 'active'
  ) x
  where x.u <> v_creator
  limit 1;
  if v_scope <> 'creator' and v_partner is null then raise exception 'This Wee link is not active'; end if;

  v_req := case v_scope
    when 'creator' then array[v_creator]
    when 'partner' then array[v_partner]
    else array[v_creator, v_partner]
  end;
  if not (v_me = any(v_req)) then raise exception 'This one is not yours to mark'; end if;

  if v_private then
    v_complete := p_done;
  else
    if p_done then
      insert into public.weee_marks (item_kind, item_id, conversation_id, user_id)
      values (p_kind, p_item, v_conv, v_me)
      on conflict do nothing;
    else
      delete from public.weee_marks where item_kind = p_kind and item_id = p_item and user_id = v_me;
    end if;
    v_complete := not exists (
      select 1 from unnest(v_req) r
      where not exists (select 1 from public.weee_marks m where m.item_kind = p_kind and m.item_id = p_item and m.user_id = r)
    );
  end if;

  if p_kind = 'plan' then
    update public.weee_plans set done_at = case when v_complete then coalesce(done_at, now()) else null end where id = p_item;
  else
    update public.weee_tasks
       set done_by = case when v_complete then coalesce(done_by, v_me) else null end,
           done_at = case when v_complete then coalesce(done_at, now()) else null end
     where id = p_item;
  end if;

  if p_done and not v_private then
    if v_complete then
      -- A finished task is announced by its own trigger.
      if p_kind = 'plan' and v_scope <> 'creator' then
        perform public.weee_push_partner(v_conv, v_me, 'Plan done: ' || v_title, 'plans', p_item);
      end if;
    else
      perform public.weee_push_partner(v_conv, v_me, 'Marked done: ' || v_title || '. Your turn.',
        case when p_kind = 'plan' then 'plans' else 'tasks' end, p_item);
    end if;
  end if;
end;
$$;
revoke all on function public.set_wee_mark(text, uuid, boolean) from public, anon;
grant execute on function public.set_wee_mark(text, uuid, boolean) to authenticated;
