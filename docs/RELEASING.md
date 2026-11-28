# Releasing

How a change gets from your laptop to your friends' phones. Weeez has two release paths. Picking the wrong one is the most common reason a change "does not show up".

## Pick the path

| You changed | Path | Friends reinstall? |
| --- | --- | --- |
| Screens, styles, logic, text, anything in `src/` | Update | No |
| SQL or an edge function only | Database or function deploy | No |
| A native package (install or version change), `app.config.js`, permissions, app icon or name | New build | Yes, install the new APK |

If you are unsure, ask: does the change need code that is compiled into the Android app itself? Examples are the camera, location, notifications and anything added with `npx expo install`. If yes, it needs a build.

## Before any release

1. Check types.

```
npx tsc --noEmit
```

2. Commit. Commit messages contain only the description of the change.

```
git add -A && git commit -m "what changed"
```

3. Confirm `.env` and `google-services.json` are not staged.

```
git status
```

## Path 1: Update (no reinstall)

```
eas update --channel production --environment production --message "what changed"
```

How phones receive it:
1. Open the app. It checks for an update in the background and downloads it.
2. Close the app fully (swipe it out of recent apps).
3. Open it again. The new code runs now.

So a friend needs two opens, and the second must be a real restart, not a return from the background.

The Settings screen shows the version line, which tells you which build and update a phone is on.

## Path 2: New build (reinstall)

```
eas build -p android --profile production
```

The build takes roughly 10 to 15 minutes. When it finishes, get the download link:

```
eas build:list --limit 1 --platform android --non-interactive
```

The "Application Archive URL" is the APK. Send that link to your friends. Installing it over the old app keeps their login and chats. They do not need to uninstall.

## The fingerprint rule

`runtimeVersion` uses the `fingerprint` policy. EAS computes a fingerprint from the native parts of the project. An update only reaches phones whose installed build has the same fingerprint.

What this means in practice:
* Adding or changing a native package changes the fingerprint. Phones on the old build stop receiving new updates.
* Updates published before you add the native package still reach the old phones. So publish pending updates first, then install the native package and build.
* If a friend is on an old APK, an update you published after a native change will not reach them. They must install the newest APK.

To check what is published:

```
eas update:list --branch production --limit 3 --non-interactive
```

Each entry shows a platform and a Runtime Version. An Android update reaches a phone only if its Runtime Version matches the Runtime Version of the build installed on that phone (see `eas build:list`).

## Database changes

SQL migrations are numbered files in the migrations folder. They are not part of an app update.

1. Open the Supabase dashboard, go to SQL Editor, paste the migration and run it.
2. Check the result row at the bottom of the file, which most migrations include.
3. Commit the file so the repo matches the database.

Run a migration before you publish the app update that depends on it, so no phone asks for something that does not exist yet.

If the Supabase CLI times out or answers 403, use the SQL Editor. It always works.

## Edge function changes

Redeploy the function after any edit (for example `livekit-token`) and check its secrets are still set. Secrets never go into the repo.

## Checking a release worked

1. Settings version line on a phone shows the expected build.
2. Fully restart the app twice.
3. Open the screen you changed.
4. For a database change, run a query that proves it, such as `select count(*) from the_new_table`.

## When a change does not appear

Work through these in order.

1. Was the app fully closed and reopened twice? A return from the background does not apply an update.
2. Does `eas update:list` show the update for Android, and does its Runtime Version match the installed build?
3. Is the phone on an old APK? Compare the build on the phone with the newest one in `eas build:list`.
4. Did you add a native package after building? Then the code asks for something the installed APK does not contain. Build again.
5. Did the script or the command print an error? Nothing was published if it did.

## Build settings worth knowing

* Android builds are arm64 only, to keep the APK small.
* R8 minification is off. Turning it on caused a missing class crash in a calls library.
* `app.config.js` is the same locally and on EAS, using `APP_VARIANT`. Do not make it differ between the two, or the fingerprint will not match and updates will fail.
* Push notifications use FCM v1 credentials set through `eas credentials`.

## Never

* Never commit `.env`, `google-services.json` or any key.
* Never paste a secret into a chat or an issue. If one leaks, rotate it.
* Never publish an update that depends on a database change you have not run yet.