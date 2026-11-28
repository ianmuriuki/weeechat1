# Weeez

A private chat and calling app for a small circle of friends, built with Expo and Supabase. One admin approves who gets in. Chats, groups, photos, voice notes, calls and push notifications work like the apps people already know, and each pair of friends also gets a shared space called Wee.

Status: in use by around 30 friends on Android. iOS is not built or tested.

## What it does

**Accounts and access**
* Invite only signup. New accounts wait as pending until the admin approves them.
* The admin can approve, reject or deactivate accounts. Deactivated accounts disappear from everyone's chat list and come back if approved again.

**Messaging**
* Direct chats and groups, with delivered and read ticks.
* Reply, edit, delete, react with any emoji, pin messages, pin chats, copy, copy link.
* Photos with a preview before sending (swipe, crop, rotate, caption), albums for photos sent together, a full screen swipe viewer with download and reply.
* Voice notes, files, GIFs and stickers (GIPHY), emoji panel.
* Full history loads as you scroll up.
* Works offline: chats open from the phone, messages queue and send when the connection returns, and the app never signs you out just because it has no internet.

**Calls**
* Voice and video calls through LiveKit, with ringing, full screen incoming call and call log entries inside the chat.

**Notifications**
* Push with sound and vibration, reply and mark as read from the notification, notifications clear when you read the chat.

**Wee (per pair of friends)**
* Two accounts link to each other: one sends a request, the other confirms, the admin approves.
* Shared plans with a calendar picker, shared tasks, daily check in with a short note, workouts, nudges, and a question of the day drawn from the database.
* Distance card: both people choose to share their location, and the app shows how far apart they are. Location updates while the app is open.

**Me**
* A personal space for each user.

## Stack

| Area | Choice |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, TypeScript, Expo Router |
| Backend | Supabase: Postgres, Auth, Storage, Realtime, Edge Functions |
| Calls | LiveKit (token issued by the `livekit-token` edge function) |
| Push | Expo push service with FCM v1 credentials |
| GIFs and stickers | GIPHY API |
| Builds and updates | EAS Build and EAS Update |

Android package: `com.weeez.app`. EAS project: `@muriuki-iann/weeez`.

## Project layout

```
src/
  app/(app)/        Routes: chat, weee, admin, invites, settings
  screens/          ChatScreen, Onboarding
  components/       MessageBubble, MessageMenu, AlbumBubble, MediaViewer,
                    SendPreview, MediaPanel, GifPanel, PushBridge, weee/*
  hooks/            useWeeeData, useQuestionOfDay, useTheme, and others
  lib/              supabase client, session, chat, media, outbox, cache,
                    push, icons, avatar
  theme/            tokens, type, Wee palette
supabase/
  migrations/       Numbered SQL files, applied in order
  functions/        Edge functions (livekit-token)
```

The migrations folder and function names above follow the numbering used so far (0014 onward are the Weeez migrations). Check the repo for the exact current list.

## Getting started

Requirements: Node, an Expo account, a Supabase project, a LiveKit project, a GIPHY API key.

1. Install packages.

```
npm install
```

2. Create a `.env` file in the project root with these names (values come from your own accounts):

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_KEY=
EXPO_PUBLIC_GIPHY_KEY=
```

3. Apply the SQL migrations to your Supabase project in order, using the Supabase SQL Editor or the Supabase CLI.

4. Set the LiveKit secrets on the `livekit-token` edge function and deploy it.

5. Start the app.

```
npx expo start --clear
```

Check types before committing:

```
npx tsc --noEmit
```

## Releasing

There are two ways a change reaches phones.

**Update, no reinstall.** For changes to JavaScript, styles and screens.

```
eas update --channel production --environment production --message "what changed"
```

People get it the next time they open the app. The first open downloads it and the next open runs it.

**New build, reinstall.** Needed when a native package is added or changed, or app config changes.

```
eas build -p android --profile production
```

Installing the new APK over the old one keeps logins and chats. The runtime version uses the `fingerprint` policy, so an update only reaches phones whose installed build has the same fingerprint. If you add a native package, publish pending updates first, then build.

## Security and privacy

* Every table uses Row Level Security. Server functions that act for a user are `security definer` with an empty `search_path`.
* Never commit `.env` or `google-services.json`.
* Messages are stored readable in the database. The app is not end to end encrypted, and the person who runs the Supabase project can read them. Say this plainly to anyone you invite.
* Location is stored only while a person is sharing, in one row per person. Only the other person in an active Wee link can read it. Stopping sharing deletes the row.

## Known limits

* Location updates only while the app is open.
* Voice notes and files do not queue offline yet. Text does.
* Text and sticker drawing on photos before sending is not built.
* Group chats have simpler read ticks than direct chats.
* iOS has not been built or tested.

## Roadmap ideas

These are ideas, not commitments.

* Text and sticker overlays on photos.
* Offline queue for media and voice notes.
* A reminder notification before a shared plan starts.
* Separate question sets for friends and for couples.
* Admin tools to permanently delete an account and its data.

## License

MIT# Weeez

A private chat and calling app for a small circle of friends, built with Expo and Supabase. One admin approves who gets in. Chats, groups, photos, voice notes, calls and push notifications work like the apps people already know, and each pair of friends also gets a shared space called Wee.

Status: in use by around 30 friends on Android. iOS is not built or tested.

## What it does

**Accounts and access**
* Invite only signup. New accounts wait as pending until the admin approves them.
* The admin can approve, reject or deactivate accounts. Deactivated accounts disappear from everyone's chat list and come back if approved again.

**Messaging**
* Direct chats and groups, with delivered and read ticks.
* Reply, edit, delete, react with any emoji, pin messages, pin chats, copy, copy link.
* Photos with a preview before sending (swipe, crop, rotate, caption), albums for photos sent together, a full screen swipe viewer with download and reply.
* Voice notes, files, GIFs and stickers (GIPHY), emoji panel.
* Full history loads as you scroll up.
* Works offline: chats open from the phone, messages queue and send when the connection returns, and the app never signs you out just because it has no internet.

**Calls**
* Voice and video calls through LiveKit, with ringing, full screen incoming call and call log entries inside the chat.

**Notifications**
* Push with sound and vibration, reply and mark as read from the notification, notifications clear when you read the chat.

**Wee (per pair of friends)**
* Two accounts link to each other: one sends a request, the other confirms, the admin approves.
* Shared plans with a calendar picker, shared tasks, daily check in with a short note, workouts, nudges, and a question of the day drawn from the database.
* Distance card: both people choose to share their location, and the app shows how far apart they are. Location updates while the app is open.

**Me**
* A personal space for each user.

## Stack

| Area | Choice |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, TypeScript, Expo Router |
| Backend | Supabase: Postgres, Auth, Storage, Realtime, Edge Functions |
| Calls | LiveKit (token issued by the `livekit-token` edge function) |
| Push | Expo push service with FCM v1 credentials |
| GIFs and stickers | GIPHY API |
| Builds and updates | EAS Build and EAS Update |

Android package: `com.weeez.app`. EAS project: `@muriuki-iann/weeez`.

## Project layout

```
src/
  app/(app)/        Routes: chat, weee, admin, invites, settings
  screens/          ChatScreen, Onboarding
  components/       MessageBubble, MessageMenu, AlbumBubble, MediaViewer,
                    SendPreview, MediaPanel, GifPanel, PushBridge, weee/*
  hooks/            useWeeeData, useQuestionOfDay, useTheme, and others
  lib/              supabase client, session, chat, media, outbox, cache,
                    push, icons, avatar
  theme/            tokens, type, Wee palette
supabase/
  migrations/       Numbered SQL files, applied in order
  functions/        Edge functions (livekit-token)
```

The migrations folder and function names above follow the numbering used so far (0014 onward are the Weeez migrations). Check the repo for the exact current list.

## Getting started

Requirements: Node, an Expo account, a Supabase project, a LiveKit project, a GIPHY API key.

1. Install packages.

```
npm install
```

2. Create a `.env` file in the project root with these names (values come from your own accounts):

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_KEY=
EXPO_PUBLIC_GIPHY_KEY=
```

3. Apply the SQL migrations to your Supabase project in order, using the Supabase SQL Editor or the Supabase CLI.

4. Set the LiveKit secrets on the `livekit-token` edge function and deploy it.

5. Start the app.

```
npx expo start --clear
```

Check types before committing:

```
npx tsc --noEmit
```

## Releasing

There are two ways a change reaches phones.

**Update, no reinstall.** For changes to JavaScript, styles and screens.

```
eas update --channel production --environment production --message "what changed"
```

People get it the next time they open the app. The first open downloads it and the next open runs it.

**New build, reinstall.** Needed when a native package is added or changed, or app config changes.

```
eas build -p android --profile production
```

Installing the new APK over the old one keeps logins and chats. The runtime version uses the `fingerprint` policy, so an update only reaches phones whose installed build has the same fingerprint. If you add a native package, publish pending updates first, then build.

## Security and privacy

* Every table uses Row Level Security. Server functions that act for a user are `security definer` with an empty `search_path`.
* Never commit `.env` or `google-services.json`.
* Messages are stored readable in the database. The app is not end to end encrypted, and the person who runs the Supabase project can read them. Say this plainly to anyone you invite.
* Location is stored only while a person is sharing, in one row per person. Only the other person in an active Wee link can read it. Stopping sharing deletes the row.

## Known limits

* Location updates only while the app is open.
* Voice notes and files do not queue offline yet. Text does.
* Text and sticker drawing on photos before sending is not built.
* Group chats have simpler read ticks than direct chats.
* iOS has not been built or tested.

## Roadmap ideas

These are ideas, not commitments.

* Text and sticker overlays on photos.
* Offline queue for media and voice notes.
* A reminder notification before a shared plan starts.
* Separate question sets for friends and for couples.
* Admin tools to permanently delete an account and its data.

## License

Not decided. All rights reserved until a license is added.