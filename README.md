# LaMetric Time Water Reminder

A poll-based LaMetric Time Indicator App that reminds you to drink water. Every setting is configured in the LaMetric Time phone app: chime, sound, interval, active hours, days, timezone, and message.

The device polls a small JSON endpoint and shows one of three states:

- **Reminder due** — animated filling glass, your message, a hydration frame, and an optional chime
- **Between reminders** — bobbing droplet and a countdown such as `NEXT 35M`
- **Quiet hours / inactive day** — dimmed night droplet, `OFF`, and the next active time

## Deploy on Vercel (recommended)

Importing this GitHub repository on [vercel.com](https://vercel.com) is enough. Vercel serves:

- `GET /api/lametric` — Indicator App JSON
- `GET /` and `GET /preview` — browser LED preview
- `GET /health` — health check

### One-click GitHub import

1. Open [https://vercel.com/new](https://vercel.com/new).
2. Import `tobybennett22/water_reminder_lametric`.
3. Leave the framework preset as **Other** and deploy. No environment variables or build command are required.
4. Copy the production URL, for example `https://water-reminder-lametric.vercel.app`.

The Indicator App poll URL is:

```text
https://YOUR-APP.vercel.app/api/lametric
```

Until query options are added in LaMetric Developer, that bare URL defaults to test mode and returns the due reminder so the clock can be checked immediately. After options are configured, the scheduled hours apply unless `test=true` is set.

### Vercel CLI (optional)

```bash
npx vercel
```

## Create the LaMetric Indicator App

1. Sign in at [https://developer.lametric.com](https://developer.lametric.com).
2. Click **Create** and choose **Indicator App**.
3. Draw or pick an 8×8 app icon, then add a **Name** frame with placeholder text such as `WATER`.
4. Set **Communication type** to **Poll**.
5. Set **Poll frequency** to **1 minute** so the 5-minute reminder window is caught reliably.
6. Paste this URL template, replacing the host with your Vercel domain:

```text
https://YOUR-APP.vercel.app/api/lametric?chime=${chime}&sound=${sound}&interval=${interval}&start_time=${start_time}&end_time=${end_time}&days=${days}&tz=${tz}&message=${message}
```

7. Add the app options below. The option **Id** must match the query parameter name exactly.

| Id | Title | Type | Default / choices |
| --- | --- | --- | --- |
| `chime` | Chime | **Switch** | On |
| `sound` | Sound | **Choices** | `water1`, `water2`, `notification`, `positive1`, `positive4`, `bicycle` |
| `interval` | Interval (minutes) | **Choices** | `15`, `30`, `45`, `60`, `90`, `120`, `180`, `240` |
| `start_time` | Start Time | **Text** | `08:00` |
| `end_time` | End Time | **Text** | `21:00` |
| `days` | Days | **Choices** | `all`, `weekdays`, `weekends` |
| `tz` | Timezone | **Text** | `Europe/London` |
| `message` | Message | **Text** | `DRINK WATER` |

Optional query parameters the endpoint also accepts, if you want to add them later:

| Parameter | Purpose |
| --- | --- |
| `window` | Minutes after each interval boundary that still count as due (default `5`) |
| `icon` | LaMetric icon id such as `a439` or `i1234` |
| `test` | `true` or `1` forces the reminder animation and chime immediately. With no query options at all, test mode defaults to on so a new poll URL can be checked straight away. Pass `test=false` to use the scheduled hours. |

`days` also accepts a custom list such as `mon,wed,fri` if you change that field to Text.

8. Save the app.

### Private install vs LaMetric Market

**Private (install on your own LaMetric Time immediately)**

1. Enable **Private app**.
2. Click **Save**, then **Publish**. Private apps skip Market review.
3. Open the LaMetric Time phone app, add the private app, and install it on your clock.
4. Open the app settings on the phone and set chime, interval, hours, days, timezone, and message.

**Public LaMetric Market**

1. Leave **Private app** off and choose Market categories such as Health.
2. Publish and submit for review.
3. After approval, anyone can install it and configure the same phone-app fields.

Indicator apps also have a device **Notify** switch. This endpoint already includes a `sound` object when a reminder is due and Chime is on. You can still enable Notify on the clock if you want LaMetric to play its own change sound as a backup.

## Local development

Requires Node.js 20 or later.

```bash
npm test
npm start
```

Then open [http://localhost:3000/preview](http://localhost:3000/preview).

Useful URLs:

```text
http://localhost:3000/api/lametric
http://localhost:3000/api/lametric?test=false
http://localhost:3000/api/lametric?test=true
http://localhost:3000/api/lametric?chime=false&interval=30&days=weekdays
http://localhost:3000/health
```

Regenerate the 8×8 GIFs and `src/icons.js`:

```bash
npm run build:icons
```

## Query behaviour

| Parameter | Default | Notes |
| --- | --- | --- |
| `chime` | `true` | `true`/`false`/`1`/`0`/`on`/`off` |
| `sound` | `water1` | Included only when chime is on **and** a reminder is due |
| `interval` | `60` | Clamped to 15–240 minutes |
| `start_time` / `end_time` | `08:00` / `21:00` | 24-hour `HH:MM`. Active from start inclusive to end exclusive |
| `days` | `all` | `all`, `weekdays`, `weekends`, or `mon,tue,...` |
| `tz` | `Europe/London` | IANA timezone, DST-aware via `Intl.DateTimeFormat` |
| `message` | `DRINK WATER` | Uppercased and cleaned for the LED display |
| `window` | `5` | Due window after each interval boundary |
| `test` | on when the request has no query options; otherwise off | Forces the due state for a live preview on the clock. `test=false` restores the scheduled hours |

Example due payload:

```json
{
  "frames": [
    { "icon": "data:image/gif;base64,...", "text": "DRINK WATER" },
    { "icon": "data:image/gif;base64,...", "text": "STAY HYDRATED" },
    { "icon": "data:image/gif;base64,...", "text": "CHEERS" }
  ],
  "sound": { "category": "notifications", "id": "water1", "repeat": 1 }
}
```

## Other hosting options

### Cloudflare Workers

```bash
npx wrangler deploy
```

Point the Indicator App at `https://water-reminder-lametric.<your-subdomain>.workers.dev/api/lametric` and keep the same query template.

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
https://europe-west2-YOUR_PROJECT_ID.cloudfunctions.net/lametric
```

If you also deploy Hosting, `/api/lametric` is rewritten to the same function:

```bash
npx -y firebase-tools@latest deploy --only functions,hosting
```

```text
https://YOUR_PROJECT_ID.web.app/api/lametric
```

### Local LAN notification test

This talks to a clock on your network. Credentials stay in environment variables.

```bash
export LAMETRIC_IP=192.168.1.50
export LAMETRIC_API_KEY=your-device-api-key
npm run push:local
```

The script posts to `https://$LAMETRIC_IP:4343/api/v2/device/notifications`.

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
