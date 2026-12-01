-- Message yourself: one private chat per person, kept at the top of the chat list by the app.
create or replace function public.get_self_chat()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  k text;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  k := 'self:' || uid::text;
  select id into cid from public.conversations where direct_key = k;
  if cid is null then
    begin
      insert into public.conversations (kind, created_by, direct_key) values ('direct', uid, k) returning id into cid;
      insert into public.conversation_members (conversation_id, user_id, role) values (cid, uid, 'member');
    exception when unique_violation then
      select id into cid from public.conversations where direct_key = k;
    end;
  end if;
  return cid;
end;
$$;

revoke all on function public.get_self_chat() from public, anon;
grant execute on function public.get_self_chat() to authenticated;

select 'get_self_chat ready' as result;