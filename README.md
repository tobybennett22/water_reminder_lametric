# LaMetric Time Water Reminder

A poll-based LaMetric Time **Indicator App** that reminds you to drink water. The clock fetches JSON from this project and keeps the frames on screen.

In `mode=schedule`, the default display holds one reminder-slot label until the next slot:

- **Active hours** — filling glass and a stable label such as `DRINK 10:00`, unchanged until `11:00`
- **Quiet hours / inactive day** — dimmed night droplet and the static label `OFF HOURS`

Create an **Indicator App** (Poll) or use **My Data DIY**. A **Notification App** cannot poll this URL and will not keep the reminder on the clock.

LaMetric Time Poll Indicator Apps ignore a `sound` field in the JSON. To hear a chime, turn on **Notify** and pick a Notification Sound in the LaMetric Time phone app. **Notify** chimes on every frame text change, so the default schedule holds `DRINK 10:00` until the next slot instead of flipping back to an idle label.

Optional tracking adds:

- LaMetric middle-button glass logging and a native `goalData` progress bar
- Android Google Health / Health Connect intake sync
- Smart on-track reminder skipping, snooze, and repeat nudges
- A timezone-aware daily streak and progress-based water-drop icons

## Deploy on Vercel (recommended)

Importing this GitHub repository on [vercel.com](https://vercel.com) is enough. Vercel serves:

- `GET /api/lametric` — Indicator App / My Data DIY JSON
- `GET`/`POST /api/log` — log a glass, undo, reset, or read today
- `GET`/`POST /api/sync` and `/api/intake` — Android Health Connect / Tasker intake sync
- `GET`/`POST /api/snooze` — pause nudges
- `GET`/`POST /api/nudge` and `/api/push` — evaluate or send a reminder nudge
- `GET /api/status` — today's totals, streak, and nudge state
- `GET /` and `GET /preview` — browser LED preview and setup page
- `GET /health` — health check

### One-click GitHub import

1. Open [https://vercel.com/new](https://vercel.com/new).
2. Import `tobybennett22/water_reminder_lametric`.
3. Leave the framework preset as **Other** and deploy.
4. Copy the production URL, for example `https://water-reminder-lametric.vercel.app`.

The clock poll URL for the real timetable and Notify chime is:

```text
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule
```

The bare URL `https://YOUR-APP.vercel.app/api/lametric` stays in test mode and always returns the due reminder. That is useful for a first display check, but Notify will not chime because the frames never change.

### Persistence and optional secrets

Without extra configuration the API uses an in-memory store. That is enough for local development, tests, and a first deploy, but Vercel serverless instances do not share memory. For button logs, Health Connect sync, streaks, and snooze to survive across requests, add a Redis/KV store:

| Variable | Purpose |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST API |
| `KV_REST_API_URL` + `KV_REST_API_TOKEN` | Vercel KV REST API |

Optional auth and Push variables:

| Variable | Purpose |
| --- | --- |
| `WATER_API_TOKEN` or `WATER_SYNC_TOKEN` | If set, `/api/log`, `/api/sync`, `/api/snooze`, `/api/nudge`, and `/api/status` require `?token=...`, `Authorization: Bearer ...`, or `X-Water-Token` |
| `LAMETRIC_PUSH_URL` + `LAMETRIC_ACCESS_TOKEN` | Cloud Push URL and access token from a Push Indicator App or Notification App |

`/api/lametric` stays open so the clock can poll it.

### Vercel CLI (optional)

```bash
npx vercel
```

## Get the chime on LaMetric Time

1. Create a **Poll Indicator App**, or install **My Data DIY**.
2. Set the poll / data URL to:

```text
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule
```

3. Install the app on the clock.
4. In the LaMetric Time phone app, open that app's options, enable **Notify**, and pick a Notification Sound such as **Water**.
5. Leave idle mode on the default hold behavior. At 10:00 the clock shows `DRINK 10:00` and keeps that text until 11:00, when it changes to `DRINK 11:00`. Notify therefore chimes **once per reminder**.

Hold-slot text is the default in `mode=schedule` because Notify chimes on every text change. A static idle label such as `HYDRATED` would chime when the reminder starts **and again** when it flips back to `HYDRATED`. A live countdown such as `NEXT 29M`, `NEXT 28M` would chime every minute.

Optional idle modes:

```text
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule&idle=static
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule&idle=countdown
```

`idle=static` flips between `HYDRATED` and `DRINK WATER`. `idle=countdown` shows `NEXT 29M` while waiting. Do not use those modes if Notify is enabled, unless you want the extra chimes.

## Fastest clock check: My Data DIY

1. Install **My Data DIY** from the LaMetric Market onto your clock.
2. For a first display check, set the data URL to:

```text
https://water-reminder-lametric.vercel.app/api/lametric
```

3. Save. The clock should show `DRINK WATER` with the filling-glass animation.

That bare URL stays in test mode. For the real schedule and Notify chime, use:

```text
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule
```

My Data DIY has no phone-app option fields. Add any custom hours to the query string if needed, for example `mode=schedule&interval=60&start_time=08:00&end_time=21:00&tz=Europe/London`.

## Create the LaMetric Indicator App

Follow these LaMetric Developer Portal steps exactly so the native options form appears in the phone app.

1. Sign in at [https://developer.lametric.com](https://developer.lametric.com).
2. Click **Create**, then choose **Indicator App**. Do **not** choose Notification App or Button App.
3. Choose or draw an 8×8 app icon.
4. Add one **Name** frame. Set the placeholder text to `WATER`.
5. Set **Communication type** to **Poll**. Local Push only works on your LAN and will not fetch the Vercel URL.
6. Paste this poll URL into **URL to get data from**. Do **not** add `${interval}` or other placeholders. LaMetric appends each option as a query parameter automatically:

```text
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule
```

7. Set **Poll frequency** to **1 minute**.
8. Open **Add options to your app** and add these fields. The **Id** must match the query parameter name exactly, including underscores.

| Id | Title | Type | Default | Choices, if any |
| --- | --- | --- | --- | --- |
| `interval` | Interval (minutes) | **Single Choice** | `60` | `15`, `30`, `45`, `60`, `90`, `120`, `180`, `240` |
| `start_time` | Start Time | **Text Field** | `08:00` | |
| `end_time` | End Time | **Text Field** | `21:00` | |
| `days` | Days | **Single Choice** | `all` | `all`, `weekdays`, `weekends` |
| `tz` | Timezone | **Text Field** | `Europe/London` | |
| `message` | Message | **Text Field** | `DRINK WATER` | |
| `idle` | Idle display | **Single Choice** | `hold` | `hold`, `static`, `countdown` |

9. Enter an app name such as `Water Reminder` and a short description.
10. Enable **Private app** if this clock is only for you.
11. Click **Save**, then **Publish**. Private apps skip Market review. Wait for the confirmation email.

Optional query parameters the endpoint also accepts:

| Parameter | Purpose |
| --- | --- |
| `mode` | `schedule` uses the real timetable. `test` forces the due reminder. A bare `/api/lametric` request with no query also defaults to test mode. |
| `idle` | `hold` (default) keeps `DRINK 10:00` until the next slot so Notify chimes once per reminder. `static` flips between `HYDRATED` and `DRINK WATER`. `countdown` shows `NEXT 29M`. |
| `window` | Minutes after each interval boundary that still count as due for `idle=static` and `idle=countdown` (default `5`) |
| `icon` | LaMetric icon id such as `a439` or `i1234` |
| `icon_style` | `gif` (default custom icons) or `id` to use official gallery ids such as `a482` |
| `show_goal` | `1` adds a native `goalData` progress frame. When intake tracking is active, the goal frame is shown unless `show_goal=0`. |
| `show_streak` | `1` adds a `5D STREAK` frame |
| `smart_skip` | `1` skips the reminder when intake is on track, recently logged, snoozed, or the daily goal is met. Enabled automatically once tracking is active unless `smart_skip=0`. |
| `goal_ml` / `glass_ml` | Daily goal and glass size. Defaults `2000` and `250`. |
| `test` | `true` or `1` forces the reminder animation immediately. `test=false` uses the scheduled hours. |
| `chime` / `sound` | Accepted for compatibility. Indicator App poll JSON cannot play a sound; use the phone-app **Notify** switch instead. These fields are used by the optional local LAN notification script. |

`days` also accepts a custom list such as `mon,wed,fri` if you change that field to **Text Field**.

### Private install vs LaMetric Market

**Private (install on your own LaMetric Time immediately)**

1. Enable **Private app**.
2. Click **Save**, then **Publish**. Private apps skip Market review.
3. Open the LaMetric Time phone app, go to Market, switch the filter to **Private**, add the app, and install it on your clock.
4. Open the app in the LaMetric Time phone app. The options form should show Interval, Start Time, End Time, Days, Timezone, Message, and Idle display.
5. In that same phone-app options screen, enable **Notify** and pick a Notification Sound such as **Water**.

**Public LaMetric Market**

1. Leave **Private app** off and choose Market categories such as Health.
2. Publish and submit for review.
3. After approval, anyone can install it and configure the same phone-app fields.

If the clock still shows the placeholder `WATER` frame, the poll is failing. Confirm the app is a Poll Indicator App, the URL is `https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule`, and `GET` of that URL returns JSON with a top-level `frames` array.

## Log a glass with the LaMetric middle action button

LaMetric Indicator Apps can fire a GET request when the middle action button is pressed. A `200` response shows the success check mark, then the clock polls `/api/lametric` again.

1. Open the Indicator App on [https://developer.lametric.com](https://developer.lametric.com).
2. Enable **Take action when user clicks action button**.
3. Set the action URL to:

```text
https://water-reminder-lametric.vercel.app/api/log?action=log&glass_ml=250&goal_ml=2000&tz=Europe/London
```

4. If `WATER_API_TOKEN` is configured, append `&token=YOUR_TOKEN`.
5. Save and publish the app again, then reinstall it on the clock if LaMetric asks you to.

Useful logging URLs:

```text
GET /api/log                         log one glass (default 250 ml)
GET /api/log?action=undo             undo the last glass today
GET /api/log?action=reset            reset today's intake
GET /api/log?action=status           read today's hydration state
POST /api/log                        same actions with a JSON body
```

`/api/action` and `/api/drink` are aliases of `/api/log`.

After the first log or sync, `mode=schedule` can show a native goal frame:

```json
{
  "frames": [
    { "icon": "data:image/gif;base64,...", "text": "DRINK 10:00" },
    { "icon": "data:image/gif;base64,...", "goalData": { "start": 0, "current": 750, "end": 2000, "unit": "ml" } }
  ]
}
```

In `idle=hold`, the first frame stays `DRINK HH:MM` for the whole slot, so Notify still chimes once when the slot changes. The goal frame has no changing text.

## Android Google Health / Health Connect sync

Toby logs water on Android. Google Health writes Hydration records into Health Connect. This app accepts those records, plus simple Tasker / MacroDroid / curl payloads.

### Health Connect Webhook

1. Install **Google Health** and log drinks from **Health → Nutrition → Add Hydration**. Confirm the drinks appear in Health Connect.
2. Install **Health Connect Webhook** from the Play Store (`com.hcwebhook.app`, GitHub [mcnaveen/health-connect-webhook](https://github.com/mcnaveen/health-connect-webhook)).
3. Grant **Hydration** read permission and enable the Hydration data type.
4. Add a webhook:
   - URL: `https://water-reminder-lametric.vercel.app/api/sync`
   - Delivery format: **JSON**
   - If `WATER_SYNC_TOKEN` is set, add header `Authorization: Bearer YOUR_TOKEN`, or use `https://water-reminder-lametric.vercel.app/api/sync?token=YOUR_TOKEN`
5. Leave the default incremental sync on. New records look like:

```json
{
  "timestamp": "2026-01-15T09:00:00Z",
  "app_version": "1.9.0",
  "timezone": "Europe/London",
  "hydration": [
    {
      "liters": 0.25,
      "start_time": "2026-01-15T08:10:00+00:00",
      "end_time": "2026-01-15T08:10:00+00:00",
      "metadata": { "id": "health-connect-record-id" }
    }
  ]
}
```

The endpoint converts `liters` to millilitres, adds new records, updates edited ids, and subtracts deleted hydration ids. Older millilitre payloads such as `{ "hydration": [{ "ml": 250, "time": "..." }] }` are also accepted.

### Tasker, MacroDroid, or curl

Daily total, useful if an automation sums today's Health Connect hydration:

```bash
curl -X POST "https://water-reminder-lametric.vercel.app/api/sync" \
  -H "Content-Type: application/json" \
  -d '{"total_ml":1500,"tz":"Europe/London"}'
```

Incremental drink:

```bash
curl -X POST "https://water-reminder-lametric.vercel.app/api/intake" \
  -H "Content-Type: application/json" \
  -d '{"delta_ml":250}'
```

Liters from a Health Connect reading:

```bash
curl -X POST "https://water-reminder-lametric.vercel.app/api/sync" \
  -H "Content-Type: application/json" \
  -d '{"liters":0.25}'
```

Tasker HTTP Request settings:

- Method: `POST`
- URL: `https://water-reminder-lametric.vercel.app/api/sync`
- Headers: `Content-Type: application/json` and, if needed, `Authorization: Bearer YOUR_TOKEN`
- Body: `{"delta_ml":250}` or `{"total_ml":%WATER_TODAY_ML}`

MacroDroid HTTP Request uses the same URL, method, headers, and JSON body.

`GET /api/sync?total_ml=1500` and `GET /api/intake?delta_ml=250` also work.

### Smart on-track skip

When tracking is active, or when `smart_skip=1` is set, the poll URL suppresses the reminder and shows `ON TRACK`, `GOAL MET`, or `SNOOZED` if:

- a drink was logged recently
- today's intake is already on or ahead of the expected pace inside the active window
- `goal_ml` has been reached
- a snooze is still active

Set `smart_skip=0` to keep the original reminder frames even after logging.

## Snooze, Push notifications, and local repeat nudges

Pause reminders:

```text
GET /api/snooze?minutes=30
GET /api/snooze?action=clear
```

Evaluate whether a reminder or repeat nudge is due:

```text
GET /api/nudge?mode=schedule
GET /api/push?dry_run=1
```

A nudge is due when the current slot is active, no drink has been logged since that slot started, the user is not on track, and snooze has expired. If the drink is still missing, the nudge repeats every 15 minutes (`repeat=15`).

If `LAMETRIC_PUSH_URL` and `LAMETRIC_ACCESS_TOKEN` are set, `/api/nudge` posts a rich Push payload with a water icon, goal bar, and optional sound. Create a **Push** Indicator App or Notification App in the LaMetric Developer Portal, copy the Push URL and access token, and add them as Vercel env vars. Point any cron service at `/api/nudge` every 5–15 minutes. If a token is configured, call `/api/nudge?token=YOUR_TOKEN`.

### Local LAN helper

A home computer or Raspberry Pi can poll Vercel and push straight to the clock:

```bash
export WATER_STATUS_URL=https://water-reminder-lametric.vercel.app
export LAMETRIC_IP=192.168.1.50
export LAMETRIC_API_KEY=your-device-api-key
export LAMETRIC_SOUND=water1
npm run nudge:local
```

The script calls `/api/nudge?dry_run=1`, respects snooze and on-track skips, and posts to `http://$LAMETRIC_IP:8080/api/v2/device/notifications` with Basic Auth `dev:$LAMETRIC_API_KEY`. Set `LAMETRIC_USE_HTTPS=1` to use `https://$LAMETRIC_IP:4343` instead. Use `--once` for a single check. Repeat nudges continue until a drink is logged.

The older one-shot local notification command is still available:

```bash
export LAMETRIC_IP=192.168.1.50
export LAMETRIC_API_KEY=your-device-api-key
npm run push:local
```

## Streaks and progress icons

Daily totals are stored by calendar day in `tz` (default `Europe/London`). The streak is the number of consecutive days that reached `goal_ml`. Today counts once the goal is already met; otherwise the streak is the run of previous completed days.

```text
/api/lametric?mode=schedule&show_streak=1
```

shows a stable frame such as `5D STREAK`.

When tracking is active, the clock picks a water-drop icon from daily progress: empty, low, mid, high, goal-met, or the animated due drop. `icon_style=id` uses official LaMetric gallery ids (`i623`, `i863`, `i2253`, `a1167`, `a482`). An explicit `icon=` override still wins.

## Local development

Requires Node.js 20 or later.

```bash
npm test
npm start
```

Then open [http://localhost:3000/preview](http://localhost:3000/preview). The preview can copy the `?mode=schedule` URL, log a glass, snooze, inspect the streak, show the Android Health Connect setup snippet, and preview the LaMetric JSON frames.

Useful URLs:

```text
http://localhost:3000/api/lametric
http://localhost:3000/api/lametric?mode=schedule
http://localhost:3000/api/lametric?mode=schedule&idle=static
http://localhost:3000/api/lametric?mode=schedule&idle=countdown
http://localhost:3000/api/lametric?mode=schedule&show_goal=1&show_streak=1
http://localhost:3000/api/status
http://localhost:3000/api/log
http://localhost:3000/api/sync
http://localhost:3000/health
```

Regenerate the 8×8 GIFs and `src/icons.js`:

```bash
npm run build:icons
```

## Query behaviour

| Parameter | Default | Notes |
| --- | --- | --- |
| `mode` | test when the request has no query options; otherwise schedule | `schedule` uses the timetable. Bare `/api/lametric` stays in test mode so a new poll URL can be checked straight away |
| `idle` | `hold` | `hold` keeps `DRINK 10:00` until the next slot. `static` flips between `HYDRATED` and `DRINK WATER`. `countdown` shows a live `NEXT 29M` countdown |
| `interval` | `60` | Clamped to 15–240 minutes |
| `start_time` / `end_time` | `08:00` / `21:00` | 24-hour `HH:MM`. Active from start inclusive to end exclusive |
| `days` | `all` | `all`, `weekdays`, `weekends`, or `mon,tue,...` |
| `tz` | `Europe/London` | IANA timezone, DST-aware via `Intl.DateTimeFormat` |
| `message` | `DRINK WATER` | Uppercased and cleaned for the LED display |
| `window` | `5` | Due window after each interval boundary for `idle=static` and `idle=countdown` |
| `test` | on when the request has no query options; otherwise off | Forces the due state. `mode=schedule` turns test mode off unless `test=true` is also set |
| `chime` | `true` | Used only by the local LAN notification script |
| `sound` | `water1` | Used only by the local LAN notification script |

Unsubstituted placeholders such as `${message}` or `{{message}}` are ignored, so a mistyped poll URL still falls back to defaults.

Outside the active hours, `mode=schedule` shows the static label `OFF HOURS`. That is expected at night with the default `08:00`–`21:00` window.

Example default schedule payload during the 10:00 slot:

```json
{
  "frames": [
    { "icon": "data:image/gif;base64,...", "text": "DRINK 10:00" }
  ]
}
```

Bare `/api/lametric` and `mode=test` still return the animated due frames `DRINK WATER`, `STAY HYDRATED`, and `CHEERS`.

The poll response contains only `frames`. Each `icon` is an 8×8 animated GIF data URI, which My Data DIY and Indicator Apps accept alongside standard `i...` / `a...` icon ids. Frame `duration` is in milliseconds and stays within the 10 second limit. Poll frames never include a Notification-only `sound` field.

## Other hosting options

### Cloudflare Workers

```bash
npx wrangler deploy
```

Point the Indicator App at `https://water-reminder-lametric.<your-subdomain>.workers.dev/api/lametric?mode=schedule`.

### Firebase Cloud Functions (optional)

The Vercel files are the primary deploy path. Firebase is included if you prefer Google Cloud hosting in `europe-west2`.

Cloud Functions Node.js 20 was decommissioned on 30 October 2026, so `functions/package.json` targets Node.js 22.

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use YOUR_PROJECT_ID
npm run sync:functions
npx -y firebase-tools@latest deploy --only functions
```

Use the HTTPS URL printed by the deploy, typically:

```text
https://europe-west2-YOUR_PROJECT_ID.cloudfunctions.net/lametric?mode=schedule
```

If you also deploy Hosting, `/api/lametric` is rewritten to the same function:

```bash
npx -y firebase-tools@latest deploy --only functions,hosting
```

```text
https://YOUR_PROJECT_ID.web.app/api/lametric?mode=schedule
```

## Project layout

```text
api/                      Vercel serverless endpoints
vercel.json               Preview and health rewrites
src/reminder.js           Indicator payload builder
src/hydration.js          Intake, streak, skip, snooze, and nudge logic
src/store.js              Upstash/KV REST adapter with memory fallback
src/notify.js             Push and local notification payloads
src/gif8x8.js             Zero-dependency 8×8 GIF encoder
src/icons.js              Embedded GIF data URIs and gallery ids
src/server.js             Local HTTP server
preview/index.html        LED matrix preview and setup page
public/index.html         Same preview, served by Vercel
scripts/local-lametric-nudge.mjs  LAN repeat-nudge helper
worker/                   Cloudflare Worker adapter
functions/                Optional Firebase Functions v2 adapter
test/                     node --test suite
```
