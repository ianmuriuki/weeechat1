-- Message notifications get the Reply and Mark as read buttons, and GIFs and stickers read as "GIF" and "Sticker".
begin;

CREATE OR REPLACE FUNCTION public.notify_new_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_title text;
  v_body text;
  v_name text;
  v_duration int;
  v_messages jsonb;
begin
  if new.deleted_at is not null then
    return new;
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), 'New message')
  into v_title
  from public.profiles p
  where p.id = new.sender_id;
  v_title := coalesce(v_title, 'New message');

  if new.media_id is not null then
    select m.name, round(m.duration_ms / 1000.0)::int
    into v_name, v_duration
    from public.media m
    where m.id = new.media_id;
  end if;

  v_body := case new.kind
    when 'text' then left(btrim(coalesce(new.body, '')), 160)
    when 'link' then left(btrim(coalesce(new.body, '')), 160)
    when 'image' then case
      when new.max_views is not null then 'Photo'
      else coalesce(nullif(left(btrim(coalesce(new.body, '')), 160), ''), 'Photo')
    end
    when 'video' then 'Video'
    when 'voice' then 'Voice message' || case
      when v_duration is not null then ', ' || (v_duration / 60)::text || ':' || lpad((v_duration % 60)::text, 2, '0')
      else ''
    end
    when 'file' then coalesce(nullif(v_name, ''), 'File')
    when 'gif' then 'GIF'
    when 'sticker' then 'Sticker'
    else 'New message'
  end;
  v_body := coalesce(nullif(v_body, ''), 'New message');

  select jsonb_agg(jsonb_build_object(
    'to', t.token,
    'title', v_title,
    'body', v_body,
    'sound', 'default',
    'channelId', 'messages_v2',
    'categoryId', 'message',
    'priority', 'high',
    'data', jsonb_build_object(
      'type', 'message',
      'conversationId', new.conversation_id,
      'messageId', new.id
    )
  ))
  into v_messages
  from public.push_tokens t
  join public.conversation_members cm on cm.user_id = t.user_id
  where cm.conversation_id = new.conversation_id
    and cm.user_id <> new.sender_id;

  if v_messages is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_messages,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Accept', 'application/json'
      )
    );
  end if;
  return new;
exception when others then
  raise warning 'on_message_push failed: %', sqlerrm;
  return new;
end;
$function$;

commit;
          