# Architecture

How Weeez fits together. Read the README first for what the app does and how to run it.

Where a detail comes from code I have only seen in part, it is marked **Unconfirmed**. Check those against the repo before relying on them.

## The big picture

```
Phone (Expo app)
  |  supabase-js: Auth, queries, RPC, Storage, Realtime
  v
Supabase  ---------------------------------------------+
  Postgres (tables, RLS, functions, triggers)          |
  Storage (bucket chat_media)                          |
  Edge Function livekit-token ----> LiveKit (calls)    |
  pg_net triggers ----------------> Expo push service  |
                                       |               |
                                       v               |
                                  FCM v1 -> phone  <---+
```

The app talks to one backend, Supabase. There is no custom server. Anything that needs a secret or a trusted decision lives in Postgres (functions and Row Level Security) or in the edge function.

## App structure

* **Routes** are in `src/app/(app)/`: chat list, chat room, chat info, media, weee, admin, invites, settings. Expo Router maps files to screens.
* **Screens** hold the large screens: `ChatScreen` (the whole chat room) and `Onboarding` (sign in).
* **Components** are the reusable pieces: message bubbles, the message menu, the photo viewer, the send preview, the media panel, the push bridge, and the Wee pages under `components/weee/`.
* **lib** holds the logic that is not UI: the Supabase client, session, chat queries, media, outbox, cache, push, icons.
* **hooks** hold data hooks, mainly `useWeeeData` and `useQuestionOfDay`, plus `useTheme`.
* **theme** holds tokens (spacing, radius, sizes), type, and the Wee palette.

Providers wrap the signed in app in `(app)/_layout.tsx`, in this order: `UnreadProvider`, then `CallProvider`, with `CallUI` drawn on top. The layout also decides between the phone layout (with the bottom `NavPill`) and the wide `DesktopShell` at widths over 820.

## Sign in and session (`lib/session.tsx`)

* The Supabase client keeps the login in AsyncStorage and refreshes the token automatically while the app is in front.
* On start, `getSession` is called. If it fails because the phone is offline and the token is old, the app falls back to the login saved in storage, opens normally, and retries every 10 seconds until the token can be refreshed. Only a real `SIGNED_OUT` event clears the login.
* The profile (`display_name`, `avatar_path`, `status`, `is_admin`) is read with retries and cached per user in AsyncStorage, so a bad connection never turns the admin into a normal member.
* `status` is `pending`, `approved` or `rejected`. Only approved accounts get in. A user with no display name is sent to finish their profile.

All network calls go through `friendlyFetch` in `lib/supabase.ts`, which turns failed requests into one message: "No internet connection. Connect and try again."

## Chat

### Loading and storing messages

1. When a chat opens, the last cached copy (`chat.<conversationId>` in AsyncStorage, up to 300 messages) shows immediately.
2. The newest 100 messages are fetched from the server and merged in.
3. Scrolling to the top fetches 100 older messages at a time (`loadOlder`) until the first message is reached.
4. A realtime channel for the conversation adds new, edited and deleted messages as they happen. Before subscribing, any stale channel with the same name is removed.

Messages are keyed by `client_id`, a value the phone creates, so a message sent from the phone and the same message returning from the server merge into one instead of duplicating. The list is sorted newest first and rendered in an inverted FlatList.

A "clear chat" setting hides everything before the clearing time for that user. The messages stay in the database.

### Sending and the offline queue (`lib/outbox.ts`)

* Text sent without internet goes into the outbox and shows with a pending clock. `flushOutbox` sends the queue in order when the connection returns.
* Photos are not queued offline yet. A photo needs internet to upload, and it shows as failed with a retry button if it cannot send.
* Delivered state is set by the `mark_all_delivered` function when a phone receives messages. Read state is set when the chat is open and visible.

### Inbox (`lib/inbox`)

The chat list comes from `useInbox`, which loads each conversation with its last message using the `my_last_messages()` function, and caches the result for offline opening. Chats whose other person is not approved are filtered out. The list of hidden accounts is stored on the phone so they never flash on screen. Unread counts come from `UnreadProvider`.

### Message kinds

`text`, `image`, `file`, `audio`, `gif`, `sticker`, and `call` (a synthetic row built from call history, not a stored message). GIF and sticker messages carry `meta` with the GIPHY URL and size, and only `giphy.com` URLs are accepted. Wee replies into the chat carry extra `meta` fields (`wq`, `wa`, `wn`, `wk`) that draw the quoted question or check in.

### Albums

Albums are a display idea only. Nothing is stored as an album. At render time, consecutive image messages from the same sender, within two minutes of each other, with no caption and no view limit, are drawn as one grid bubble. The underlying messages stay separate, so reactions, replies and the menu still work per photo.

## Media (`lib/media.ts`)

* Photos are resized to at most 1600 px wide and saved as JPEG at 0.75 quality before upload, to make the free storage last. Limits: 25 MB per file, 10 photos per pick.
* Files go to the private Storage bucket `chat_media`. The app reads them through signed URLs valid for one hour, cached in memory.
* A `media` row describes each upload (path, kind, mime type, size, width, height, duration, waveform).
* The send preview lets the user crop, rotate and caption before sending. Crop and rotate use `expo-image-manipulator`.
* Photos with a view limit use `max_views` and the `consume_view` function, and stay out of the swipe gallery.
* The full screen viewer downloads by opening a signed URL that forces a file download, so no extra native package is needed.

## Calls

* The app asks the `livekit-token` edge function for a LiveKit token, then joins a room.
* A `calls` table tracks each call (caller, status, answered and ended times). Statuses include ringing, ended, declined and missed. `ack_ringing` tells the caller the other phone is ringing.
* `CallProvider` listens for new rows, `CallUI` draws the full screen incoming and active call UI, and finished calls appear in the chat timeline.
* The `calls` notification channel gives the ringtone behaviour on Android.

## Push notifications (`lib/push.ts`, `components/PushBridge.tsx`)

1. The app registers an Expo push token for the user.
2. Database triggers use `pg_net` to call the Expo push service. Helper functions `weee_push_users` and `weee_push_partner` build the payloads.
3. Expo delivers through FCM v1 (credentials are set with `eas credentials`).
4. On the phone, `PushBridge` receives taps and actions.

Android channels: `messages_v2`, `alerts_v2`, `calls`, `workout`. Notification categories: `call`, and `message` with Reply and Mark as read actions. Reply sends through `sendChatMessage`. Opening the chat clears that chat's notifications.

Wee notifications carry `type: 'weee'`, the `conversationId`, a `focus` (which card) and an `itemId`. A tap opens the Wee page and scrolls to that card.

## Wee

Wee is the shared space for two linked friends. It hangs off a direct conversation.

### Linking

`wee_links` ties two users to a conversation. Its `status` moves through `pending_partner`, `pending_admin`, `active`, and can end as `declined` or `revoked`. Both friends must agree, then the admin approves. `account_features` and `wee_link_features` control which Wee features each account and link have, and the admin switches them.

### Data

Tables used by the page (names from the migrations): `weee_plans`, `weee_tasks`, `weee_checkins`, `weee_moves`, `weee_nudges`, `weee_answers`, `weee_settings`, `weee_marks`, and `wee_questions`. The personal Me space uses the `me_*` tables. `useWeeeData` loads and updates all of this for a week at a time and subscribes to realtime changes.

Rules enforced in the database:
* Both people mark a plan or task done. Only the creator can delete it.
* A check in note is limited to 200 characters.
* The question of the day comes from `wee_question_for(date)`, which maps the date to a row in `wee_questions`, so the list can change without an app update. Answers keep the question they were answered with.

### Location

`wee_locations` holds one row per sharing user. The `set_my_location` and `stop_sharing_location` functions write it. A Row Level Security policy lets a user read their own row and the row of someone they have an active Wee link with. The `LocationCard` component asks for foreground location permission on first open, sends updates while the app is open, and computes the distance on the phone.

## Security model

* Row Level Security is on for every table. The app only ever uses the public anon key plus the signed in user's token.
* Functions that must bypass RLS to do their job are `security definer` with `search_path` set to empty and check `auth.uid()` themselves.
* Admin only actions (approve accounts, add questions, switch features) check `is_admin` inside the database function, not in the app.
* Secrets (LiveKit keys, the service role key, FCM credentials) never enter the app. They live in Supabase secrets and EAS.
* Messages are readable in the database. This is not end to end encryption.

## Updates and versions

* `runtimeVersion` uses the `fingerprint` policy. JavaScript changes ship with `eas update`. Native changes need a new build, and an update only reaches phones whose installed build has the same fingerprint.
* `app.config.js` is the same locally and on EAS, using `APP_VARIANT`.
* Android builds are arm64 only, with R8 minification off, to keep the APK small and avoid a missing class crash.

## Conventions

* No emoji used as icons. All icons come from `lib/icons.tsx`.
* No `console` logging in shipped code.
* Errors shown to users are short and friendly. Raw errors never appear.
* Colors, spacing and sizes come from `theme/`, not inline values, except inside the Wee cards and photo viewers where fixed values are used on purpose.
* Text avoids dashes and AI sounding phrases.

## Unconfirmed

* Exact names and places of the realtime typing channel and the pinned message storage.
* The full column lists of each table. See the migrations for the truth.
* Whether the call history query is limited, and by how much.