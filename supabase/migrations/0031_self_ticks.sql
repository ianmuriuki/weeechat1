-- Messages you send to yourself are delivered and read at once (double blue tick).
create or replace function public.self_chat_ticks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.conversations c
    where c.id = new.conversation_id and c.direct_key = 'self:' || new.sender_id::text
  ) then
    new.delivered_at := coalesce(new.delivered_at, now());
    new.read_at := coalesce(new.read_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists zz_self_chat_ticks on public.messages;
create trigger zz_self_chat_ticks
before insert on public.messages
for each row execute function public.self_chat_ticks();

-- Messages already sent to yourself.
update public.messages m
set delivered_at = coalesce(m.delivered_at, m.created_at), read_at = coalesce(m.read_at, m.created_at)
from public.conversations c
where c.id = m.conversation_id and c.direct_key = 'self:' || m.sender_id::text and (m.read_at is null or m.delivered_at is null);

select 'self chat ticks ready' as result;