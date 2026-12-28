#!/usr/bin/env node
/**
 * Home-computer / Raspberry Pi helper.
 * Polls the Vercel nudge endpoint and, when a reminder is due, posts a
 * Local Notification to the LaMetric Time on the LAN.
 *
 * Required env:
 *   WATER_STATUS_URL   e.g. https://water-reminder-lametric.vercel.app
 *   LAMETRIC_IP
 *   LAMETRIC_API_KEY
 *
 * Optional:
 *   WATER_API_TOKEN / WATER_SYNC_TOKEN
 *   LAMETRIC_SOUND=water1
 *   NUDGE_INTERVAL_MS=60000
 *   LAMETRIC_USE_HTTPS=1   use https://IP:4343 instead of http://IP:8080
 */

import http from "node:http";
import https from "node:https";
import { fileURLToPath } from "node:url";

function env(name, fallback = "") {
  return String(process.env[name] ?? fallback).trim();
}

function required(name) {
  const value = env(name);
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export function statusUrl(base = required("WATER_STATUS_URL"), token = env("WATER_API_TOKEN") || env("WATER_SYNC_TOKEN")) {
  const url = new URL("/api/nudge", base.endsWith("/") ? base : `${base}/`);
  url.searchParams.set("dry_run", "1");
  url.searchParams.set("mode", "schedule");
  if (token) url.searchParams.set("token", token);
  return url;
}

export function localNotificationUrl({
  ip = required("LAMETRIC_IP"),
  httpsMode = env("LAMETRIC_USE_HTTPS") === "1",
} = {}) {
  return httpsMode
    ? `https://${ip}:4343/api/v2/device/notifications`
    : `http://${ip}:8080/api/v2/device/notifications`;
}

export function buildLocalBody(preview, { sound = env("LAMETRIC_SOUND", "water1"), chime = env("LAMETRIC_CHIME", "true") } = {}) {
  const frames = preview?.frames || preview?.model?.frames || [
    { icon: "a482", text: "DRINK WATER" },
  ];
  const body = {
    priority: "warning",
    icon_type: "info",
    model: {
      frames,
      cycles: 1,
    },
  };
  if (!["0", "false", "off", "no"].includes(String(chime).toLowerCase())) {
    body.model.sound = { category: "notifications", id: sound || "water1", repeat: 1 };
  }
  return body;
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }
  if (!response.ok) {
    throw new Error(`Request failed ${response.status}: ${text}`);
  }
  return payload;
}

export async function checkNudgeState({
  base = required("WATER_STATUS_URL"),
  token = env("WATER_API_TOKEN") || env("WATER_SYNC_TOKEN"),
} = {}) {
  return fetchJson(statusUrl(base, token));
}

export function postLocalNotification({
  ip = required("LAMETRIC_IP"),
  apiKey = required("LAMETRIC_API_KEY"),
  body,
  httpsMode = env("LAMETRIC_USE_HTTPS") === "1",
} = {}) {
  const payload = JSON.stringify(body);
  const auth = Buffer.from(`dev:${apiKey}`).toString("base64");
  const client = httpsMode ? https : http;
  const port = httpsMode ? 4343 : 8080;

  return new Promise((resolve, reject) => {
    const req = client.request(
      {
        hostname: ip,
        port,
        path: "/api/v2/device/notifications",
        method: "POST",
        rejectUnauthorized: false,
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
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
    req.write(payload);
    req.end();
  });
}

export async function markNudgeSent({
  base = required("WATER_STATUS_URL"),
  token = env("WATER_API_TOKEN") || env("WATER_SYNC_TOKEN"),
} = {}) {
  const url = new URL("/api/nudge", base.endsWith("/") ? base : `${base}/`);
  url.searchParams.set("mark", "1");
  url.searchParams.set("mode", "schedule");
  if (token) url.searchParams.set("token", token);
  return fetchJson(url);
}

export async function runOnce(options = {}) {
  const state = await checkNudgeState(options);
  if (!state.due) {
    return { sent: false, reason: state.reason, state };
  }
  const body = buildLocalBody(state.preview, options);
  const pushed = await postLocalNotification({ ...options, body });
  await markNudgeSent(options);
  return { sent: true, pushed, state };
}

async function loop() {
  const interval = Number(env("NUDGE_INTERVAL_MS", "60000")) || 60000;
  const once = process.argv.includes("--once");
  const tick = async () => {
    try {
      const result = await runOnce();
      if (result.sent) {
        console.log(`Nudged LaMetric (${result.state.reason})`);
      } else {
        console.log(`No nudge (${result.reason})`);
      }
    } catch (error) {
      console.error(error.message);
      if (once) process.exitCode = 1;
    }
  };
  await tick();
  if (!once) setInterval(tick, interval);
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  loop();
}
