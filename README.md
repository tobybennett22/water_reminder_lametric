# LaMetric Time Water Reminder

A poll-based LaMetric Time **Indicator App** that reminds you to drink water. The clock fetches JSON from this project and keeps the frames on screen.

The device shows one of three states:

- **Reminder due** — animated filling glass, your message, a hydration frame, and a cheers frame
- **Between reminders** — bobbing droplet and the static label `WATER OK`
- **Quiet hours / inactive day** — dimmed night droplet and the static label `OFF HOURS`

Create an **Indicator App** (Poll) or use **My Data DIY**. A **Notification App** cannot poll this URL and will not keep the reminder on the clock.

LaMetric Time Poll Indicator Apps ignore a `sound` field in the JSON. To hear a chime, turn on **Notify** and pick a Notification Sound in the LaMetric Time phone app. **Notify** fires when the displayed frame text changes between polls, so scheduled idle text stays the same until a reminder is due.

## Deploy on Vercel (recommended)

Importing this GitHub repository on [vercel.com](https://vercel.com) is enough. Vercel serves:

- `GET /api/lametric` — Indicator App / My Data DIY JSON
- `GET /` and `GET /preview` — browser LED preview
- `GET /health` — health check

### One-click GitHub import

1. Open [https://vercel.com/new](https://vercel.com/new).
2. Import `tobybennett22/water_reminder_lametric`.
3. Leave the framework preset as **Other** and deploy. No environment variables or build command are required.
4. Copy the production URL, for example `https://water-reminder-lametric.vercel.app`.

The clock poll URL for the real timetable and Notify chime is:

```text
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule
```

The bare URL `https://YOUR-APP.vercel.app/api/lametric` stays in test mode and always returns the due reminder. That is useful for a first display check, but Notify will not chime because the frames never change.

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
5. Leave idle text on the default static mode. Between reminders the clock shows `WATER OK`. When a reminder is due, the text changes to `DRINK WATER`, so Notify chimes **once per reminder**.

Static idle text is the default in `mode=schedule` because a live countdown such as `NEXT 29M`, `NEXT 28M` would change on every poll and make Notify chime every minute. If you still want the countdown on the display, use:

```text
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule&idle=countdown
```

Do not use `idle=countdown` if Notify is enabled, unless you want a chime on every poll.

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

1. Sign in at [https://developer.lametric.com](https://developer.lametric.com).
2. Click **Create** and choose **Indicator App**. Do **not** choose Notification App or Button App.
3. Draw or pick an 8×8 app icon, then add a **Name** frame with placeholder text such as `WATER`.
4. Set **Communication type** to **Poll**. Local Push only works on your LAN and will not fetch the Vercel URL.
5. Set **Poll frequency** to **1 minute** so the 5-minute reminder window is caught reliably.
6. Paste this poll URL. Do **not** add `${chime}` or other placeholders. LaMetric appends each option as a query parameter automatically:

```text
https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule
```

7. Add the app options below. The option **Id** must match the query parameter name exactly.

| Id | Title | Type | Default / choices |
| --- | --- | --- | --- |
| `interval` | Interval (minutes) | **Choices** | `15`, `30`, `45`, `60`, `90`, `120`, `180`, `240` |
| `start_time` | Start Time | **Text** | `08:00` |
| `end_time` | End Time | **Text** | `21:00` |
| `days` | Days | **Choices** | `all`, `weekdays`, `weekends` |
| `tz` | Timezone | **Text** | `Europe/London` |
| `message` | Message | **Text** | `DRINK WATER` |

Optional query parameters the endpoint also accepts, if you want to add them later:

| Parameter | Purpose |
| --- | --- |
| `mode` | `schedule` uses the real timetable. `test` forces the due reminder. A bare `/api/lametric` request with no query also defaults to test mode. |
| `idle` | `static` (default) keeps `WATER OK` / `OFF HOURS` unchanged between polls so Notify chimes once per reminder. `countdown` shows `NEXT 29M` and similar live idle text. |
| `window` | Minutes after each interval boundary that still count as due (default `5`) |
| `icon` | LaMetric icon id such as `a439` or `i1234` |
| `test` | `true` or `1` forces the reminder animation immediately. `test=false` uses the scheduled hours. |
| `chime` / `sound` | Accepted for compatibility. Indicator App poll JSON cannot play a sound; use the phone-app **Notify** switch instead. These fields are used by the optional local LAN notification script. |

`days` also accepts a custom list such as `mon,wed,fri` if you change that field to Text.

8. Save the app.

### Private install vs LaMetric Market

**Private (install on your own LaMetric Time immediately)**

1. Enable **Private app**.
2. Click **Save**, then **Publish**. Private apps skip Market review.
3. Open the LaMetric Time phone app, go to Market, switch the filter to **Private**, add the app, and install it on your clock.
4. Open the app settings on the phone and set interval, hours, days, timezone, and message.
5. In the LaMetric Time phone app, open the app's options, enable **Notify**, and pick a Notification Sound such as **Water**.

**Public LaMetric Market**

1. Leave **Private app** off and choose Market categories such as Health.
2. Publish and submit for review.
3. After approval, anyone can install it and configure the same phone-app fields.

If the clock still shows the placeholder `WATER` frame, the poll is failing. Confirm the app is a Poll Indicator App, the URL is `https://water-reminder-lametric.vercel.app/api/lametric?mode=schedule`, and `GET` of that URL returns JSON with a top-level `frames` array.

## Local development

Requires Node.js 20 or later.

```bash
npm test
npm start
```

Then open [http://localhost:3000/preview](http://localhost:3000/preview). The preview can copy the `?mode=schedule` URL and switch between static idle text and the optional countdown.

Useful URLs:

```text
http://localhost:3000/api/lametric
http://localhost:3000/api/lametric?mode=schedule
http://localhost:3000/api/lametric?mode=schedule&idle=countdown
http://localhost:3000/api/lametric?test=true
http://localhost:3000/api/lametric?mode=schedule&interval=30&days=weekdays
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
| `idle` | `static` | `static` keeps idle and off-hours text unchanged. `countdown` shows a live `NEXT 29M` countdown |
| `interval` | `60` | Clamped to 15–240 minutes |
| `start_time` / `end_time` | `08:00` / `21:00` | 24-hour `HH:MM`. Active from start inclusive to end exclusive |
| `days` | `all` | `all`, `weekdays`, `weekends`, or `mon,tue,...` |
| `tz` | `Europe/London` | IANA timezone, DST-aware via `Intl.DateTimeFormat` |
| `message` | `DRINK WATER` | Uppercased and cleaned for the LED display |
| `window` | `5` | Due window after each interval boundary |
| `test` | on when the request has no query options; otherwise off | Forces the due state. `mode=schedule` turns test mode off unless `test=true` is also set |
| `chime` | `true` | Used only by the local LAN notification script |
| `sound` | `water1` | Used only by the local LAN notification script |

Unsubstituted placeholders such as `${message}` or `{{message}}` are ignored, so a mistyped poll URL still falls back to defaults.

Outside the active hours, `mode=schedule` shows the static label `OFF HOURS`. That is expected at night with the default `08:00`–`21:00` window.

Example due payload:

```json
{
  "frames": [
    { "icon": "data:image/gif;base64,...", "text": "DRINK WATER", "duration": 4000 },
    { "icon": "data:image/gif;base64,...", "text": "STAY HYDRATED", "duration": 3000 },
    { "icon": "data:image/gif;base64,...", "text": "CHEERS", "duration": 2500 }
  ]
}
```

The poll response contains only `frames`. Each `icon` is an 8×8 animated GIF data URI, which My Data DIY and Indicator Apps accept alongside standard `i...` / `a...` icon ids. Frame `duration` is in milliseconds and stays within the 10 second limit.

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

### Local LAN notification test

This talks to a clock on your network and uses the Local Notification API, which can play `water1`. Credentials stay in environment variables.

```bash
export LAMETRIC_IP=192.168.1.50
export LAMETRIC_API_KEY=your-device-api-key
npm run push:local
```

The script posts to `https://$LAMETRIC_IP:4343/api/v2/device/notifications`. This is a one-shot notification, not the Indicator App that stays on the clock.

## Project layout

```text
api/lametric.js          Vercel serverless endpoint (primary)
api/health.js            Vercel health check
vercel.json              Preview and health rewrites
src/reminder.js          Indicator payload builder
src/gif8x8.js            Zero-dependency 8×8 GIF encoder
src/icons.js             Embedded GIF data URIs
src/server.js            Local HTTP server
preview/index.html       LED matrix preview
public/index.html        Same preview, served by Vercel
worker/                  Cloudflare Worker adapter
functions/               Optional Firebase Functions v2 adapter
test/                    node --test suite
```
