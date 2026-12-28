/**
 * Pure LaMetric Time water-reminder payload builder.
 * No I/O besides Intl timezone evaluation.
 */

import { ICONS, LAMETRIC_ICON_IDS } from "./icons.js";

export const DEFAULTS = {
  chime: true,
  sound: "water1",
  interval: 60,
  start_time: "08:00",
  end_time: "21:00",
  days: "all",
  tz: "Europe/London",
  message: "DRINK WATER",
  window: 5,
  idle: "hold",
  idleText: "HYDRATED",
  quietText: "OFF HOURS",
};

export const NOTIFICATION_SOUNDS = new Set([
  "bicycle",
  "car",
  "cash",
  "cat",
  "dog",
  "dog2",
  "energy",
  "knock-knock",
  "letter_email",
  "lose1",
  "lose2",
  "negative1",
  "negative2",
  "negative3",
  "negative4",
  "negative5",
  "notification",
  "notification2",
  "notification3",
  "notification4",
  "open_door",
  "positive1",
  "positive2",
  "positive3",
  "positive4",
  "positive5",
  "positive6",
  "statistic",
  "thunder",
  "water1",
  "water2",
  "win",
  "win2",
  "wind",
  "wind_short",
]);

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_ALIASES = {
  all: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
  weekdays: ["mon", "tue", "wed", "thu", "fri"],
  weekends: ["sat", "sun"],
};

export function queryToObject(query) {
  if (!query) return {};
  if (typeof query === "string") {
    return Object.fromEntries(new URLSearchParams(query.startsWith("?") ? query.slice(1) : query));
  }
  if (query instanceof URLSearchParams) {
    return Object.fromEntries(query.entries());
  }
  if (typeof query === "object") {
    const out = {};
    for (const [key, value] of Object.entries(query)) {
      out[key] = Array.isArray(value) ? value[0] : value;
    }
    return out;
  }
  return {};
}

export function isPlaceholderValue(value) {
  const raw = String(value ?? "").trim();
  return /^\$\{[^}]+\}$/.test(raw) || /^\{\{[^}]+\}\}$/.test(raw);
}

/** Drop empty keys and unsubstituted LaMetric URL placeholders such as `${chime}`. */
export function normalizeQuery(query) {
  const params = queryToObject(query);
  const out = {};
  for (const [key, value] of Object.entries(params)) {
    if (!key) continue;
    if (value === undefined || value === null) continue;
    const text = String(value).trim();
    if (!text || isPlaceholderValue(text)) continue;
    out[key] = value;
  }
  return out;
}

export function parseBool(value, fallback = true) {
  if (value === undefined || value === null || value === "") return fallback;
  const normalised = String(value).trim().toLowerCase();
  if (["true", "1", "on", "yes"].includes(normalised)) return true;
  if (["false", "0", "off", "no"].includes(normalised)) return false;
  return fallback;
}

export function parseInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function parseHm(value, fallback) {
  const match = String(value ?? "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return fallback;
  return hours * 60 + minutes;
}

export function formatHm(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function parseDays(value) {
  const raw = String(value ?? DEFAULTS.days).trim().toLowerCase();
  if (!raw || DAY_ALIASES[raw]) return DAY_ALIASES[raw] ?? DAY_ALIASES.all;
  const selected = [];
  for (const token of raw.split(/[,\s]+/)) {
    const key = token.slice(0, 3);
    if (DAY_ALIASES.all.includes(key) && !selected.includes(key)) selected.push(key);
  }
  return selected.length ? selected : DAY_ALIASES.all;
}

export function resolveTimeZone(tz) {
  const candidate = String(tz ?? DEFAULTS.tz).trim() || DEFAULTS.tz;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULTS.tz;
  }
}

export function getZonedParts(date, timeZone) {
  const tz = resolveTimeZone(timeZone);
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  const weekdayShort = String(parts.weekday || "").slice(0, 3).toLowerCase();
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: weekdayShort,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    timeZone: tz,
  };
}

export function sanitizeMessage(value) {
  const cleaned = String(value ?? DEFAULTS.message)
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  return (cleaned || DEFAULTS.message).slice(0, 32);
}

export function resolveSound(value) {
  const sound = String(value ?? DEFAULTS.sound).trim().toLowerCase();
  return NOTIFICATION_SOUNDS.has(sound) ? sound : DEFAULTS.sound;
}

export function resolveIconOverride(value) {
  const icon = String(value ?? "").trim();
  if (/^[ai]\d+$/i.test(icon)) return icon.toLowerCase();
  if (/^\d+$/.test(icon)) return icon;
  return null;
}

export function resolveMode(value) {
  const mode = String(value ?? "").trim().toLowerCase();
  if (mode === "schedule" || mode === "scheduled") return "schedule";
  if (mode === "test") return "test";
  return null;
}

export function resolveIdle(value) {
  const idle = String(value ?? DEFAULTS.idle).trim().toLowerCase();
  if (idle === "countdown") return "countdown";
  if (idle === "static") return "static";
  return "hold";
}

export function parseSettings(query) {
  const params = normalizeQuery(query);
  const interval = parseInteger(params.interval, DEFAULTS.interval, 15, 240);
  const windowMinutes = parseInteger(params.window, DEFAULTS.window, 1, 30);
  const mode = resolveMode(params.mode);
  // A freshly deployed Indicator App often polls with no query options yet.
  // Default test mode on in that case so the clock shows the reminder immediately.
  // ?mode=schedule (and any other explicit query) uses the real timetable.
  let testFallback = Object.keys(params).length === 0;
  if (mode === "schedule") testFallback = false;
  if (mode === "test") testFallback = true;
  return {
    chime: parseBool(params.chime, DEFAULTS.chime),
    sound: resolveSound(params.sound),
    interval,
    startMinutes: parseHm(params.start_time, parseHm(DEFAULTS.start_time, 8 * 60)),
    endMinutes: parseHm(params.end_time, parseHm(DEFAULTS.end_time, 21 * 60)),
    days: parseDays(params.days),
    tz: resolveTimeZone(params.tz),
    message: sanitizeMessage(params.message),
    window: Math.min(windowMinutes, Math.max(1, interval - 1)),
    icon: resolveIconOverride(params.icon),
    iconStyle: String(params.icon_style ?? "gif").trim().toLowerCase() === "id" ? "id" : "gif",
    mode,
    idle: resolveIdle(params.idle),
    test: parseBool(params.test, testFallback),
    showGoal: params.show_goal === undefined ? null : parseBool(params.show_goal, false),
    showStreak: parseBool(params.show_streak, false),
    smartSkip: params.smart_skip,
    goalMl: parseInteger(params.goal_ml, 2000, 250, 10000),
    glassMl: parseInteger(params.glass_ml, 250, 50, 2000),
  };
}

function weekdayFromYmd(year, month, day) {
  return WEEKDAY_KEYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

function addCalendarDays(year, month, day, delta) {
  const next = new Date(Date.UTC(year, month - 1, day + delta));
  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
    weekday: WEEKDAY_KEYS[next.getUTCDay()],
  };
}

export function isOvernightWindow(startMinutes, endMinutes) {
  return startMinutes > endMinutes;
}

export function isWithinActiveHours(minutes, startMinutes, endMinutes) {
  if (startMinutes === endMinutes) return true;
  if (startMinutes < endMinutes) return minutes >= startMinutes && minutes < endMinutes;
  return minutes >= startMinutes || minutes < endMinutes;
}

function windowOffset(minutes, startMinutes, endMinutes) {
  if (!isOvernightWindow(startMinutes, endMinutes)) return minutes - startMinutes;
  if (minutes >= startMinutes) return minutes - startMinutes;
  return minutes + 1440 - startMinutes;
}

export function currentSlotStartMinutes(parts, settings) {
  const offset = windowOffset(parts.minutes, settings.startMinutes, settings.endMinutes);
  const slotIndex = Math.floor(offset / settings.interval);
  return (settings.startMinutes + slotIndex * settings.interval) % 1440;
}

export function holdSlotText(parts, settings) {
  return `DRINK ${formatHm(currentSlotStartMinutes(parts, settings))}`;
}

function activeDayForMoment(parts, settings) {
  if (!isOvernightWindow(settings.startMinutes, settings.endMinutes)) {
    return settings.days.includes(parts.weekday);
  }
  if (parts.minutes >= settings.startMinutes) return settings.days.includes(parts.weekday);
  const previous = addCalendarDays(parts.year, parts.month, parts.day, -1);
  return settings.days.includes(previous.weekday);
}

export function findNextActiveStart(parts, settings) {
  for (let delta = 0; delta <= 7; delta += 1) {
    const candidate = addCalendarDays(parts.year, parts.month, parts.day, delta);
    if (!settings.days.includes(candidate.weekday)) continue;
    if (delta === 0 && parts.minutes >= settings.startMinutes) continue;
    if (delta === 0 && isOvernightWindow(settings.startMinutes, settings.endMinutes) && parts.minutes < settings.endMinutes) {
      continue;
    }
    const labelTime = formatHm(settings.startMinutes);
    if (delta === 0) return labelTime;
    return `${candidate.weekday.toUpperCase()} ${labelTime}`;
  }
  return formatHm(settings.startMinutes);
}

export function evaluateSchedule(settings, now = new Date()) {
  const parts = getZonedParts(now, settings.tz);
  const activeDay = activeDayForMoment(parts, settings);
  const inHours = isWithinActiveHours(parts.minutes, settings.startMinutes, settings.endMinutes);
  const active = activeDay && inHours;

  let due = false;
  let minutesToNext = settings.interval;
  let slotStartMinutes = settings.startMinutes;

  if (active) {
    const offset = windowOffset(parts.minutes, settings.startMinutes, settings.endMinutes);
    const slot = ((offset % settings.interval) + settings.interval) % settings.interval;
    slotStartMinutes = currentSlotStartMinutes(parts, settings);
    due = slot < settings.window;
    minutesToNext = slot === 0 ? settings.interval : settings.interval - slot;
    const remainingInWindow = isOvernightWindow(settings.startMinutes, settings.endMinutes)
      ? parts.minutes >= settings.startMinutes
        ? 1440 - parts.minutes + settings.endMinutes
        : settings.endMinutes - parts.minutes
      : settings.endMinutes - parts.minutes;
    if (!due && minutesToNext >= remainingInWindow) {
      minutesToNext = remainingInWindow;
    }
  }

  if (settings.test) {
    due = true;
  }

  return {
    parts,
    active: settings.test ? true : active,
    due,
    minutesToNext: Math.max(1, minutesToNext),
    slotStartMinutes,
    slotText: `DRINK ${formatHm(slotStartMinutes)}`,
    nextActiveLabel: findNextActiveStart(parts, settings),
    state: due || settings.test ? "due" : active ? "waiting" : "quiet",
  };
}

function frame(icon, text, duration) {
  const item = { icon, text };
  if (duration) item.duration = duration;
  return item;
}

function goalFrame(icon, current, goal, duration) {
  const item = {
    icon,
    goalData: {
      start: 0,
      current: Math.max(0, Math.round(Number(current) || 0)),
      end: Math.max(1, Math.round(Number(goal) || 2000)),
      unit: "ml",
    },
  };
  if (duration) item.duration = duration;
  return item;
}

function progressLevel(totalMl, goalMl) {
  const goal = Math.max(1, Number(goalMl) || 2000);
  const ratio = Math.max(0, Number(totalMl) || 0) / goal;
  if (ratio <= 0) return "empty";
  if (ratio < 0.25) return "low";
  if (ratio < 0.5) return "mid";
  if (ratio < 1) return "high";
  return "goal";
}

function hydrationIcon(settings, hydration, due) {
  if (settings.icon) return settings.icon;
  if (!hydration) return null;
  const level = due ? "drop" : progressLevel(hydration.total_ml, hydration.goal_ml);
  if (settings.iconStyle === "id") return LAMETRIC_ICON_IDS[level] || LAMETRIC_ICON_IDS.drop;
  if (due) return ICONS.drop;
  return ICONS[level] || ICONS.drop;
}

function skipText(reason) {
  if (reason === "goal_met") return "GOAL MET";
  if (reason === "snoozed") return "SNOOZED";
  return "ON TRACK";
}

function applyHydrationFrames(frames, settings, schedule, hydration) {
  if (!hydration) return frames;
  const tracking = Boolean(hydration.tracking_active);
  const showGoal = settings.showGoal === true || (settings.showGoal !== false && tracking) || Boolean(hydration.show_goal);
  const showStreak = settings.showStreak || Boolean(hydration.show_streak);
  const skip = hydration.skip;
  const useDynamic = tracking || showGoal || showStreak;
  if (!useDynamic && !skip?.skip) return frames;

  const due = schedule.state === "due" && !(skip?.skip);
  const icon = hydrationIcon(settings, hydration, due) || frames[0]?.icon;
  let next = frames.map((item) => ({ ...item, icon: settings.icon || (useDynamic ? icon : item.icon) }));

  if (skip?.skip && !settings.test && schedule.state !== "quiet") {
    // Keep a single stable skip label so idle=hold still chimes at most once
    // when the clock moves from the slot reminder onto the on-track frame.
    next = [frame(icon, skipText(skip.reason))];
  }

  if (showGoal) {
    next = [...next, goalFrame(icon, hydration.total_ml, hydration.goal_ml, 4000)];
  }
  if (showStreak) {
    const streak = Math.max(0, Number(hydration.streak) || 0);
    next = [...next, frame(icon, `${streak}D STREAK`, 3000)];
  }
  return next;
}

export function buildIndicatorPayload(query, now = new Date(), hydration = null) {
  const settings = parseSettings(query);
  const schedule = evaluateSchedule(settings, now);
  const fillIcon = settings.icon || ICONS.fill;
  const dropIcon = settings.icon || ICONS.drop;
  const quietIcon = settings.icon || ICONS.quiet;

  let frames;
  if (settings.test) {
    frames = [
      frame(fillIcon, settings.message, 4000),
      frame(fillIcon, "STAY HYDRATED", 3000),
      frame(dropIcon, "CHEERS", 2500),
    ];
  } else if (schedule.state === "quiet") {
    frames = settings.idle === "countdown"
      ? [frame(quietIcon, "OFF"), frame(quietIcon, schedule.nextActiveLabel)]
      : [frame(quietIcon, DEFAULTS.quietText)];
  } else if (settings.idle === "hold") {
    // Hold the current reminder slot until the next slot so Notify
    // chimes once when the text changes, and never flips back to idle.
    frames = [frame(fillIcon, schedule.slotText)];
  } else if (schedule.state === "due") {
    frames = [
      frame(fillIcon, settings.message, 4000),
      frame(fillIcon, "STAY HYDRATED", 3000),
      frame(dropIcon, "CHEERS", 2500),
    ];
  } else if (settings.idle === "countdown") {
    frames = [frame(dropIcon, `NEXT ${schedule.minutesToNext}M`)];
  } else {
    frames = [frame(dropIcon, DEFAULTS.idleText)];
  }

  frames = applyHydrationFrames(frames, settings, schedule, hydration);

  // Indicator App poll and My Data DIY accept `{ frames: [...] }` only.
  // Top-level `sound` belongs to the Local Notification API and can prevent
  // LaMetric Time from rendering the polled frames.
  return { frames };
}

export function buildNotificationSound(query) {
  const settings = parseSettings(query);
  return {
    category: "notifications",
    id: settings.sound,
    repeat: 1,
  };
}

export function buildReminderFromQuery(query, now = new Date(), hydration = null) {
  return buildIndicatorPayload(query, now, hydration);
}

export { weekdayFromYmd };
