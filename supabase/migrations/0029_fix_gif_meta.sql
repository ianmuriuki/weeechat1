-- Puts the GIF and sticker rule back to what it was. Migration 0028 wrongly added 'video' to it, which would
-- reject every video message. Videos may carry any meta (the preview frame path).
begin;

alter table public.messages drop constraint if exists messages_gif_meta;
alter table public.messages add constraint messages_gif_meta check (
  kind <> all (array['gif', 'sticker'])
  or (meta is not null and jsonb_typeof(meta) = 'object' and (meta ->> 'u') ~ '^https://[a-z0-9.-]+\.giphy\.com/')
);

commit;

select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.messages'::regclass and conname in ('messages_gif_meta', 'messages_kind_check');