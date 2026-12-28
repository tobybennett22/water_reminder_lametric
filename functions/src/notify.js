/**
 * Cloud Push / local notification payload helpers.
 * Poll Indicator responses must never include a top-level sound field;
 * these builders are only for Push and Local Notification APIs.
 */

import { ICONS, LAMETRIC_ICON_IDS } from "./icons.js";
import { buildNotificationSound, parseSettings, resolveSound } from "./reminder.js";
import { progressLevel } from "./hydration.js";

export function buildPushFrames({
  text = "DRINK WATER",
  totalMl = 0,
  goalMl = 2000,
  icon,
  iconStyle = "id",
} = {}) {
  const level = progressLevel(totalMl, goalMl);
  const resolvedIcon = icon
    || (iconStyle === "gif" ? (ICONS[level] || ICONS.drop) : (LAMETRIC_ICON_IDS.drop || "a482"));
  return [
    { icon: resolvedIcon, text },
    {
      icon: resolvedIcon,
      goalData: {
        start: 0,
        current: Math.max(0, Math.round(Number(totalMl) || 0)),
        end: Math.max(1, Math.round(Number(goalMl) || 2000)),
        unit: "ml",
      },
    },
  ];
}

export function buildCloudPushBody(options = {}) {
  return { frames: buildPushFrames(options) };
}

export function buildLocalNotificationBody(query = {}, status = {}) {
  const settings = parseSettings(query);
  const frames = buildPushFrames({
    text: settings.message,
    totalMl: status.total_ml,
    goalMl: status.goal_ml,
    icon: settings.icon,
    iconStyle: settings.iconStyle,
  });
  const body = {
    priority: "warning",
    icon_type: "info",
    model: {
      frames,
      cycles: 1,
    },
  };
  if (settings.chime) {
    body.model.sound = {
      category: "notifications",
      id: resolveSound(settings.sound),
      repeat: 1,
    };
  }
  return body;
}

export function pushUrlKind(url) {
  const value = String(url || "").toLowerCase();
  if (value.includes("/notifications")) return "notification";
  return "widget";
}

export function buildPushRequestBody(url, query, status) {
  if (pushUrlKind(url) === "notification") {
    return buildLocalNotificationBody(query, status);
  }
  return buildCloudPushBody({
    text: parseSettings(query).message,
    totalMl: status.total_ml,
    goalMl: status.goal_ml,
    icon: parseSettings(query).icon,
    iconStyle: parseSettings(query).iconStyle,
  });
}

export async function sendCloudPush({
  url,
  token,
  body,
  fetchImpl = fetch,
} = {}) {
  if (!url || !token) {
    return { sent: false, reason: "missing_credentials" };
  }
  const response = await fetchImpl(url, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Access-Token": token,
      "Cache-Control": "no-cache",
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return {
    sent: response.ok,
    status: response.status,
    body: text,
  };
}

export { buildNotificationSound };
