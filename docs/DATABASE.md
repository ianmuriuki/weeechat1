# Database

The Supabase Postgres schema in the `public` schema, taken from the live project. Tables and functions below are the real list. Where something is a guess from a name, it says so.

Row Level Security is on for the app's tables. Functions marked as security definer run with the owner's rights and must check `auth.uid()` themselves.

## Tables

### People and access

| Table | Columns | Purpose |
| --- | --- | --- |
| `profiles` | id, username, display_name, avatar_path, status_text, last_seen_at, status, is_admin, invited_by, approved_at, created_at | One row per user. `status` is pending, approved or rejected. `is_admin` marks the admin. |
| `invites` | id, code, created_by, created_at, expires_at, used_by, used_at | Invite codes for signup. |
| `push_tokens` | token, user_id, platform, created_at, updated_at | Expo push tokens per user and device. |
| `friendships` | id, requester_id, addressee_id, status, created_at, updated_at | Friend requests between users. |
| `account_features` | user_id, feature, enabled | Features the admin switches on or off for one account. |

### Chat

| Table | Columns | Purpose |
| --- | --- | --- |
| `conversations` | id, kind, title, avatar_path, created_by, created_at, direct_key, pinned_message_id | A direct chat or a group. `direct_key` keeps a direct chat unique per pair. `pinned_message_id` is the pinned message. |
| `conversation_members` | conversation_id, user_id, role, joined_at, last_read_at, pinned_at | Who is in a chat, their role, when they last read it, and whether they pinned the chat (`pinned_at`). |
| `messages` | id, conversation_id, sender_id, client_id, kind, body, reply_to, media_id, max_views, views_used, created_at, edited_at, delivered_at, read_at, deleted_at, meta | Every message. `client_id` is created on the phone and lets a message merge with itself. `meta` holds extras such as GIF details and Wee reply quotes. Deleting sets `deleted_at`. |
| `reactions` | message_id, conversation_id, user_id, emoji, created_at | One reaction per user per message. `emoji` is any emoji. |
| `media` | id, conversation_id, uploader_id, storage_path, kind, mime_type, name, size_bytes, width, height, duration_ms, waveform | Describes each uploaded file in the `chat_media` bucket. |
| `calls` | id, conversation_id, caller_id, kind, status, created_at, ringing_at, answered_at, ended_at | Every call and its progress. |

### Wee (a pair of friends)

| Table | Columns | Purpose |
| --- | --- | --- |
| `wee_links` | id, user_a, user_b, conversation_id, requested_by, status, decided_by, active_since, created_at, updated_at | The link between two friends. `status` runs pending_partner, pending_admin, active, and can end declined or revoked. |
| `wee_link_features` | link_id, feature, enabled | Features the admin switches on for one link. |
| `wee_questions` | position, body | The question of the day list. |
| `weee_plans` | id, conversation_id, created_by, title, plan_time, plan_day, who, cat, created_at, done_at | Shared plans. |
| `weee_tasks` | id, conversation_id, created_by, title, assignee, is_private, done_by, done_at, created_at | Shared tasks. |
| `weee_marks` | item_kind, item_id, conversation_id, user_id, created_at | Who has marked a plan or task done. Both people must mark it. |
| `weee_checkins` | conversation_id, user_id, day, mood, energy, note, created_at, updated_at | Daily check in, one per person per day. The note is limited to 200 characters. |
| `weee_moves` | id, conversation_id, user_id, day, move_type, minutes, created_at | Logged workouts. |
| `weee_nudges` | id, conversation_id, sender_id, created_at | Nudges sent to the partner. |
| `weee_answers` | conversation_id, user_id, day, question, body, created_at | Answers to the question of the day. The question text is stored with the answer, so changing the list never rewrites history. |
| `weee_settings` | conversation_id, together_since, updated_by, updated_at | Settings for a pair, such as the date they became friends. |
| `wee_locations` | user_id, lat, lng, accuracy, updated_at | One row per person who is sharing location. Deleted when they stop. |

### Me (personal)

`me_checkins`, `me_habits`, `me_moves`, `me_plans` and `me_tasks` mirror the Wee tables but belong to one user, keyed by `user_id`.

## Functions

Names are from the live database. Purposes come from the name and from the migrations I have written. Anything marked (name only) I have not read.

### Access and admin
* `is_admin`, `is_approved`, `is_member`, `is_conversation_admin`, `shares_conversation`: helpers used inside policies and other functions.
* `check_signup`, `handle_new_user`: signup checks and creating a profile for a new account.
* `create_invite`: makes an invite code.
* `list_pending`, `set_account_status`, `disable_account`: the admin lists pending accounts and approves, rejects or disables them.
* `account_feature_on`, `set_account_feature`, `set_link_feature`: feature switches for accounts and Wee links.
* `find_user`, `block_user` (name only).
* `send_friend_request`, `respond_friend_request`, `remove_friend` (name only).

### Chat
* `my_last_messages`: the last message of each chat for the signed in user, used by the chat list.
* `mark_read`, `mark_delivered`, `mark_all_delivered`, `messages_set_delivered`: delivered and read state.
* `consume_view`: uses up one view of a limited view photo.
* `set_chat_pin`: pins or unpins a chat for one user.
* `set_pinned_message`: pins a message in a conversation.
* `clear_conversation_for_everyone` (name only).
* `create_group`, `add_group_member`, `remove_group_member`, `leave_group`, `list_members`: group management.

### Calls
* `start_call`, `answer_call`, `end_call`, `ack_ringing`, `pending_call`: the call lifecycle.
* `push_call_event`, `notify_call_start`, `notify_call_missed`: push messages for calls.

### Wee
* `request_wee_link`, `confirm_wee_link`, `decide_wee_link`, `cancel_wee_link`, `end_wee_link`, `admin_create_wee_link`: the link flow.
* `list_wee_requests`, `my_wee_link`, `my_wee_allowed`, `wee_link_for`, `wee_allowed`, `wee_on`: reading link state and checking permission.
* `save_checkin`, `save_my_checkin`, `save_together_since`: writing check ins and the together since date.
* `set_wee_mark`, `cleanup_wee_marks`: marking items done and removing marks when an item is deleted.
* `wee_question_for`, `add_wee_question`, `has_answered`: the question of the day.
* `set_my_location`, `stop_sharing_location`: location sharing.
* `guard_weee_nudge`: limits how fast nudges can be sent.

### Push
* `register_push_token`, `unregister_push_token`: store and remove a phone's push token.
* `weee_push_users`, `weee_push_partner`: send a push to chosen users or to the other person in a Wee link.
* `notify_new_message`, `notify_friend_request`, `notify_friend_accepted`, `notify_signup_pending`, `notify_account_decision`, `notify_weee_answer`, `notify_weee_checkin`, `notify_weee_move`, `notify_weee_nudge`, `notify_weee_plan`, `notify_weee_settings`, `notify_weee_task`: trigger functions that send the push for each event.

### Other
* `touch_updated_at`: trigger function that keeps `updated_at` current.

## Policies

Every policy in the `public` schema, by table. Which rows each policy allows is defined in the migrations. Read the policy itself for the exact condition.

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `account_features` | yes | | | |
| `calls` | yes | | | |
| `conversations` | yes | | | |
| `conversation_members` | yes | | yes | |
| `friendships` | yes | yes | yes | |
| `invites` | yes | | | |
| `media` | yes | yes | | yes |
| `messages` | yes | yes | yes | |
| `profiles` | yes | | yes | |
| `reactions` | yes | yes | yes | yes |
| `wee_links` | yes | | | |
| `wee_link_features` | yes | | | |
| `wee_locations` | yes | | | |
| `wee_questions` | yes | | | |
| `weee_answers` | yes | yes | | |
| `weee_checkins` | yes | | | |
| `weee_marks` | yes | | | |
| `weee_moves` | yes | yes | | |
| `weee_nudges` | yes | yes | | |
| `weee_plans` | yes | yes | | yes |
| `weee_settings` | yes | | | |
| `weee_tasks` | yes | yes | yes | yes |
| `me_checkins` | yes | | | |
| `me_habits` | yes | yes | | yes |
| `me_moves` | yes | yes | | |
| `me_plans` | yes | yes | | yes |
| `me_tasks` | yes | yes | yes | yes |

What the empty cells mean:
* A table with only a select policy is changed through a function, not directly by the app. Examples: `wee_links` (link functions), `wee_locations` (`set_my_location`), `weee_checkins` (`save_checkin`), `weee_marks` (`set_wee_mark`), `weee_settings` (`save_together_since`), `profiles` insert (`handle_new_user`).
* `messages` has no delete policy. The app cannot remove a message row. Deleting a message sets `deleted_at`.
* `weee_plans` has no update policy. A plan is finished through `weee_marks`, and `done_at` is set by the database.

## Rules worth knowing

* Nothing in the database deletes old messages. There is no scheduled job or retention function in the function list. A chat that looks short is the app paging, not the data being removed.
* A person who has been disabled keeps their messages. The app hides chats with accounts that are not approved.
* Both people must mark a Wee plan or task done, and only the creator can delete it.
* Reactions allow any emoji.
* Location is readable only by the owner and by the other person in an active Wee link.

## Storage

One private bucket, `chat_media`, holds photos, voice notes and files. The app reads files through signed URLs. Avatars use `avatar_path` (bucket not confirmed in this review).

## Migrations

SQL files are numbered and applied in order. Recent ones:

| File | What it did |
| --- | --- |
| 0021 | Pinned message |
| 0022 | Message push actions (Reply and Mark as read) |
| 0023 | Question of the day from the database |
| 0024 | Wee notification targets, removed a duplicate answer trigger |
| 0025 | Check ins, plans and tasks changes, `weee_marks` |
| 0026 | New question list (212 questions) |
| 0027 | `wee_locations` and the location functions |

Earlier files cover the base schema, calls, invites, push, offline delivery (`mark_all_delivered`) and the first Wee tables. Read them in the repo for the exact contents.