-- Wee notifications now say where they lead (data.focus, data.itemId) so a tap opens the right card.
-- Also removes the duplicate answer trigger from 0023: the original on_weee_answer_push already covers answers.

drop trigger if exists trg_notify_wee_answer on public.weee_answers;
drop function if exists public.notify_wee_answer();

drop function if exists public.weee_push_partner(uuid, uuid, text);

create or replace function public.weee_push_partner(p_conversation uuid, p_actor uuid, p_body text, p_focus text default null, p_item uuid default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_title text;
  v_users uuid[];
begin
  select coalesce(nullif(btrim(p.display_name), ''), 'New activity') into v_title
  from public.profiles p where p.id = p_actor;

  select array_agg(x.u) into v_users
  from (
    select l.user_a as u from public.wee_links l where l.conversation_id = p_conversation and l.status = 'active'
    union
    select l.user_b as u from public.wee_links l where l.conversation_id = p_conversation and l.status = 'active'
  ) x
  where x.u <> p_actor;

  if v_users is not null then
    perform public.weee_push_users(
      v_users, coalesce(v_title, 'New activity'), p_body,
      jsonb_strip_nulls(jsonb_build_object('type', 'weee', 'conversationId', p_conversation, 'focus', p_focus, 'itemId', p_item))
    );
  end if;
exception when others then
  raise warning 'weee_push_partner failed: %', sqlerrm;
end;
$$;
revoke all on function public.weee_push_partner(uuid, uuid, text, text, uuid) from public, anon, authenticated;

create or replace function public.notify_weee_task()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.is_private then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.assignee = 'partner' then
      perform public.weee_push_partner(new.conversation_id, new.created_by, 'New task for you: ' || new.title, 'tasks', new.id);
    elsif new.assignee = 'both' then
      perform public.weee_push_partner(new.conversation_id, new.created_by, 'New task for both of you: ' || new.title, 'tasks', new.id);
    end if;
  elsif tg_op = 'UPDATE' then
    if old.done_at is null and new.done_at is not null and new.done_by is not null
       and not (new.assignee = 'creator' and new.done_by = new.created_by) then
      perform public.weee_push_partner(new.conversation_id, new.done_by, 'Finished a task: ' || new.title, 'tasks', new.id);
    end if;
  end if;
  return new;
exception when others then
  raise warning 'notify_weee_task failed: %', sqlerrm;
  return new;
end;
$$;

create or replace function public.notify_weee_plan()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  /* A plan marked for the creator alone stays visible but silent. */
  if new.who in ('both', 'partner') then
    perform public.weee_push_partner(
      new.conversation_id, new.created_by,
      'New plan: ' || new.title || ', ' || to_char(new.plan_day, 'FMDy FMDD FMMon')
        || ' at ' || to_char(date '2000-01-01' + new.plan_time::time, 'FMHH12:MI AM'),
      'plans', new.id
    );
  end if;
  return new;
exception when others then
  raise warning 'notify_weee_plan failed: %', sqlerrm;
  return new;
end;
$$;

create or replace function public.notify_weee_checkin()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.weee_push_partner(
    new.conversation_id, new.user_id,
    case new.mood
      when 'calm' then 'Feeling calm today'
      when 'happy' then 'Feeling happy today'
      when 'tired' then 'Feeling tired today'
      when 'stressed' then 'Feeling stressed today'
      when 'loving' then 'Feeling loving today'
      when 'hug' then 'Needs a hug today'
      else 'Checked in today'
    end,
    'checkin'
  );
  return new;
exception when others then
  raise warning 'notify_weee_checkin failed: %', sqlerrm;
  return new;
end;
$$;

create or replace function public.notify_weee_nudge()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.weee_push_partner(new.conversation_id, new.sender_id, E'\U0001F499 Thought of you', 'checkin');
  return new;
exception when others then
  raise warning 'notify_weee_nudge failed: %', sqlerrm;
  return new;
end;
$$;

create or replace function public.notify_weee_answer()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.weee_answers a
    where a.conversation_id = new.conversation_id and a.day = new.day and a.user_id <> new.user_id
  ) then
    perform public.weee_push_partner(new.conversation_id, new.user_id, 'You have both answered today''s question. Open to read.', 'question');
  else
    perform public.weee_push_partner(new.conversation_id, new.user_id, 'Answered today''s question', 'question');
  end if;
  return new;
exception when others then
  raise warning 'notify_weee_answer failed: %', sqlerrm;
  return new;
end;
$$;

create or replace function public.notify_weee_move()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.weee_push_partner(
    new.conversation_id, new.user_id,
    'Moved ' || new.minutes || case when new.minutes = 1 then ' minute' else ' minutes' end || ' (' || new.move_type || ')',
    'move'
  );
  return new;
exception when others then
  raise warning 'notify_weee_move failed: %', sqlerrm;
  return new;
end;
$$;

revoke all on function public.notify_weee_task() from public, anon, authenticated;
revoke all on function public.notify_weee_plan() from public, anon, authenticated;
revoke all on function public.notify_weee_checkin() from public, anon, authenticated;
revoke all on function public.notify_weee_nudge() from public, anon, authenticated;
revoke all on function public.notify_weee_answer() from public, anon, authenticated;
revoke all on function public.notify_weee_move() from public, anon, authenticated;