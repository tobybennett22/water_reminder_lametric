/**
 * Optional LAN push to a LaMetric Time on the same network.
 * Reads LAMETRIC_IP and LAMETRIC_API_KEY from the environment.
 */

import https from "node:https";
import { fileURLToPath } from "node:url";
import { buildNotificationSound, buildReminderFromQuery, evaluateSchedule, parseSettings } from "./reminder.js";

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Set it in the environment before running this script.`);
  }
  return value;
}

export function buildNotificationBody(query = { test: "true" }) {
  const payload = buildReminderFromQuery(query);
  const settings = parseSettings(query);
  const schedule = evaluateSchedule(settings);
  const playSound = schedule.state === "due" && settings.chime;
  return {
    priority: "warning",
    icon_type: "info",
    model: {
      frames: payload.frames,
      cycles: 1,
      ...(playSound ? { sound: buildNotificationSound(query) } : {}),
    },
  };
}

export function pushLocalNotification({
  ip = requiredEnv("LAMETRIC_IP"),
  apiKey = requiredEnv("LAMETRIC_API_KEY"),
  query = { test: "true", chime: process.env.LAMETRIC_CHIME ?? "true" },
} = {}) {
  const body = JSON.stringify(buildNotificationBody(query));
  const auth = Buffer.from(`dev:${apiKey}`).toString("base64");

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: ip,
        port: 4343,
        path: "/api/v2/device/notifications",
        method: "POST",
        rejectUnauthorized: false,
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ status: res.statusCode, body: text });
          } else {
            reject(new Error(`LaMetric responded ${res.statusCode}: ${text}`));
          }
        });
      },
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  pushLocalNotification()
    .then((result) => {
      console.log(`Pushed reminder notification (${result.status})`);
      console.log(result.body);
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
