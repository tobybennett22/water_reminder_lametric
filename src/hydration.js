/**
 * Hydration tracking: daily totals, Health Connect / Tasker sync,
 * streaks, smart reminder skipping, snooze, and nudge evaluation.
 */

import {
  DEFAULTS,
  evaluateSchedule,
  getZonedParts,
  parseBool,
  parseInteger,
  parseSettings,
  resolveTimeZone,
} from "./reminder.js";
import { ICONS, LAMETRIC_ICON_IDS } from "./icons.js";
import { createStore } from "./store.js";

export const HYDRATION_DEFAULTS = {
  goal_ml: 2000,
  glass_ml: 250,
  tz: DEFAULTS.tz,
  repeat_minutes: 15,
  recent_minutes: 45,
  history_days: 90,
};

export function dateKeyFromParts(parts) {
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function addDaysToKey(dateKey, delta) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + delta));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

export function emptyState(overrides = {}) {
  return {
    version: 1,
    goal_ml: HYDRATION_DEFAULTS.goal_ml,
    glass_ml: HYDRATION_DEFAULTS.glass_ml,
    tz: HYDRATION_DEFAULTS.tz,
    tracking_active: false,
    days: {},
    records: {},
    snooze_until: null,
    last_nudge_at: null,
    last_nudge_slot: null,
    ...overrides,
  };
}

export function normalizeState(raw) {
  const state = emptyState(raw && typeof raw === "object" ? raw : {});
  state.goal_ml = clampMl(state.goal_ml, HYDRATION_DEFAULTS.goal_ml, 250, 10000);
  state.glass_ml = clampMl(state.glass_ml, HYDRATION_DEFAULTS.glass_ml, 50, 2000);
  state.tz = resolveTimeZone(state.tz);
  state.days = state.days && typeof state.days === "object" ? state.days : {};
  state.records = state.records && typeof state.records === "object" ? state.records : {};
  state.tracking_active = Boolean(state.tracking_active);
  return state;
}

export function clampMl(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export function parseMl(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed);
}

export function litersToMl(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 1000);
}

function dayBucket(state, key) {
  if (!state.days[key]) {
    state.days[key] = { total_ml: 0, last_drink_at: null, events: [] };
  }
  const bucket = state.days[key];
  bucket.total_ml = Math.max(0, Math.round(Number(bucket.total_ml) || 0));
  bucket.events = Array.isArray(bucket.events) ? bucket.events : [];
  return bucket;
}

function pruneHistory(state, todayKey) {
  const cutoff = addDaysToKey(todayKey, -HYDRATION_DEFAULTS.history_days);
  for (const key of Object.keys(state.days)) {
    if (key < cutoff) delete state.days[key];
  }
  const recordIds = Object.keys(state.records);
  if (recordIds.length > 800) {
    const ranked = recordIds
      .map((id) => ({ id, at: state.records[id]?.at || "" }))
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
    for (const item of ranked.slice(0, recordIds.length - 600)) {
      delete state.records[item.id];
    }
  }
}

export function todayKey(tz, now = new Date()) {
  return dateKeyFromParts(getZonedParts(now, tz));
}

export function applyConfig(state, query = {}) {
  if (query.goal_ml !== undefined) state.goal_ml = clampMl(query.goal_ml, state.goal_ml, 250, 10000);
  if (query.glass_ml !== undefined) state.glass_ml = clampMl(query.glass_ml, state.glass_ml, 50, 2000);
  if (query.tz !== undefined) state.tz = resolveTimeZone(query.tz);
  return state;
}

function pushEvent(bucket, event) {
  bucket.events.push(event);
  if (bucket.events.length > 80) bucket.events = bucket.events.slice(-80);
  bucket.last_drink_at = event.at;
}

export function logGlass(state, { ml, tz, now = new Date(), source = "button" } = {}) {
  const next = normalizeState(state);
  const zone = resolveTimeZone(tz || next.tz);
  next.tz = zone;
  const amount = clampMl(ml ?? next.glass_ml, next.glass_ml, 1, 5000);
  const key = todayKey(zone, now);
  const bucket = dayBucket(next, key);
  bucket.total_ml += amount;
  pushEvent(bucket, { at: now.toISOString(), ml: amount, source, kind: "delta" });
  next.tracking_active = true;
  pruneHistory(next, key);
  return next;
}

export function undoLast(state, { tz, now = new Date() } = {}) {
  const next = normalizeState(state);
  const zone = resolveTimeZone(tz || next.tz);
  const key = todayKey(zone, now);
  const bucket = dayBucket(next, key);
  const last = bucket.events.pop();
  const amount = last ? Math.abs(Number(last.ml) || next.glass_ml) : next.glass_ml;
  bucket.total_ml = Math.max(0, bucket.total_ml - amount);
  if (last?.record_id) delete next.records[last.record_id];
  bucket.last_drink_at = bucket.events.length ? bucket.events[bucket.events.length - 1].at : null;
  next.tracking_active = true;
  return next;
}

export function resetToday(state, { tz, now = new Date() } = {}) {
  const next = normalizeState(state);
  const zone = resolveTimeZone(tz || next.tz);
  const key = todayKey(zone, now);
  next.days[key] = { total_ml: 0, last_drink_at: null, events: [] };
  for (const [id, record] of Object.entries(next.records)) {
    if (record?.date === key) delete next.records[id];
  }
  next.tracking_active = true;
  return next;
}

export function setDailyTotal(state, totalMl, { tz, now = new Date(), source = "sync", at = now } = {}) {
  const next = normalizeState(state);
  const zone = resolveTimeZone(tz || next.tz);
  next.tz = zone;
  const key = todayKey(zone, at instanceof Date ? at : now);
  const bucket = dayBucket(next, key);
  const total = Math.max(0, Math.round(Number(totalMl) || 0));
  const delta = total - bucket.total_ml;
  bucket.total_ml = total;
  pushEvent(bucket, {
    at: (at instanceof Date ? at : now).toISOString(),
    ml: delta,
    source,
    kind: "total",
  });
  next.tracking_active = true;
  pruneHistory(next, todayKey(zone, now));
  return next;
}

export function addDelta(state, deltaMl, { tz, now = new Date(), source = "sync", at = now, recordId = null } = {}) {
  const next = normalizeState(state);
  const zone = resolveTimeZone(tz || next.tz);
  next.tz = zone;
  const when = at instanceof Date ? at : now;
  const key = todayKey(zone, when);
  const bucket = dayBucket(next, key);
  const amount = Math.round(Number(deltaMl) || 0);
  bucket.total_ml = Math.max(0, bucket.total_ml + amount);
  pushEvent(bucket, {
    at: when.toISOString(),
    ml: amount,
    source,
    kind: "delta",
    record_id: recordId,
  });
  next.tracking_active = true;
  pruneHistory(next, todayKey(zone, now));
  return next;
}

function recordMl(record) {
  if (!record || typeof record !== "object") return null;
  if (record.ml !== undefined) return parseMl(record.ml);
  if (record.milliliters !== undefined) return parseMl(record.milliliters);
  if (record.volume_ml !== undefined) return parseMl(record.volume_ml);
  if (record.liters !== undefined) return litersToMl(record.liters);
  if (record.volume !== undefined) {
    const volume = Number(record.volume);
    if (!Number.isFinite(volume)) return null;
    return volume > 20 ? Math.round(volume) : litersToMl(volume);
  }
  return null;
}

function recordInstant(record, fallback) {
  const raw = record?.end_time || record?.start_time || record?.time || record?.timestamp;
  if (!raw) return fallback;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function recordId(record) {
  return record?.metadata?.id || record?.id || record?.uuid || null;
}

export function parseSyncPayload(input = {}, query = {}) {
  const body = input && typeof input === "object" ? input : {};
  const params = { ...query, ...flattenSimple(body) };
  const modeHint = String(params.sync_mode || params.mode || params.as || "").trim().toLowerCase();
  const wantsTotal = ["total", "daily", "replace"].includes(modeHint) || parseBool(params.total, false) || parseBool(params.replace_day, false);

  if (params.total_ml !== undefined || params.daily_total_ml !== undefined || params.totalMl !== undefined) {
    const total = parseMl(params.total_ml ?? params.daily_total_ml ?? params.totalMl);
    if (total !== null) return { kind: "total", total_ml: Math.max(0, total), source: "sync" };
  }

  if (Array.isArray(body.hydration) || Array.isArray(body.records)) {
    return {
      kind: wantsTotal ? "hydration_total" : "hydration_delta",
      records: body.hydration || body.records,
      deleted: Array.isArray(body.deleted) ? body.deleted : [],
      timezone: body.timezone || params.tz,
      source: "health_connect",
    };
  }

  if (params.delta_ml !== undefined || params.deltaMl !== undefined || params.increment_ml !== undefined) {
    const delta = parseMl(params.delta_ml ?? params.deltaMl ?? params.increment_ml);
    if (delta !== null) return { kind: "delta", delta_ml: delta, source: "sync" };
  }

  if (params.liters !== undefined) {
    const ml = litersToMl(params.liters);
    if (ml !== null) {
      return wantsTotal
        ? { kind: "total", total_ml: Math.max(0, ml), source: "sync" }
        : { kind: "delta", delta_ml: ml, source: "sync" };
    }
  }

  if (params.ml !== undefined || params.milliliters !== undefined) {
    const ml = parseMl(params.ml ?? params.milliliters);
    if (ml !== null) {
      return wantsTotal
        ? { kind: "total", total_ml: Math.max(0, ml), source: "sync" }
        : { kind: "delta", delta_ml: ml, source: "sync" };
    }
  }

  return { kind: "unknown" };
}

function flattenSimple(body) {
  const out = {};
  for (const key of ["total_ml", "daily_total_ml", "delta_ml", "liters", "ml", "milliliters", "tz", "goal_ml", "glass_ml", "sync_mode", "mode", "as", "total", "replace_day"]) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  return out;
}

export function applySync(state, parsed, { tz, now = new Date() } = {}) {
  let next = normalizeState(state);
  const zone = resolveTimeZone(tz || parsed.timezone || next.tz);

  if (parsed.kind === "total") {
    return setDailyTotal(next, parsed.total_ml, { tz: zone, now, source: parsed.source || "sync" });
  }
  if (parsed.kind === "delta") {
    return addDelta(next, parsed.delta_ml, { tz: zone, now, source: parsed.source || "sync" });
  }
  if (parsed.kind === "hydration_delta" || parsed.kind === "hydration_total") {
    if (parsed.kind === "hydration_total") {
      const totals = new Map();
      for (const record of parsed.records || []) {
        const ml = recordMl(record);
        if (ml === null) continue;
        const when = recordInstant(record, now);
        const key = todayKey(zone, when);
        totals.set(key, (totals.get(key) || 0) + Math.max(0, ml));
      }
      for (const [key, total] of totals.entries()) {
        const [year, month, day] = key.split("-").map(Number);
        const noon = zonedNoon(year, month, day, zone);
        next = setDailyTotal(next, total, { tz: zone, now, source: "health_connect", at: noon });
      }
    } else {
      for (const record of parsed.records || []) {
        const ml = recordMl(record);
        if (ml === null) continue;
        const when = recordInstant(record, now);
        const id = recordId(record);
        const key = todayKey(zone, when);
        if (id && next.records[id]) {
          const previous = next.records[id];
          const delta = ml - (Number(previous.ml) || 0);
          if (previous.date !== key) {
            const oldBucket = dayBucket(next, previous.date);
            oldBucket.total_ml = Math.max(0, oldBucket.total_ml - (Number(previous.ml) || 0));
            const bucket = dayBucket(next, key);
            bucket.total_ml += Math.max(0, ml);
            pushEvent(bucket, { at: when.toISOString(), ml, source: "health_connect", kind: "delta", record_id: id });
          } else if (delta !== 0) {
            const bucket = dayBucket(next, key);
            bucket.total_ml = Math.max(0, bucket.total_ml + delta);
            pushEvent(bucket, { at: when.toISOString(), ml: delta, source: "health_connect", kind: "edit", record_id: id });
          }
          next.records[id] = { ml, date: key, at: when.toISOString() };
          next.tracking_active = true;
          continue;
        }
        next = addDelta(next, ml, {
          tz: zone,
          now,
          source: "health_connect",
          at: when,
          recordId: id,
        });
        if (id) next.records[id] = { ml, date: key, at: when.toISOString() };
      }
    }

    for (const item of parsed.deleted || []) {
      if (item?.type && item.type !== "hydration") continue;
      const id = item?.id;
      if (!id || !next.records[id]) continue;
      const previous = next.records[id];
      const bucket = dayBucket(next, previous.date);
      bucket.total_ml = Math.max(0, bucket.total_ml - (Number(previous.ml) || 0));
      delete next.records[id];
      next.tracking_active = true;
    }
    pruneHistory(next, todayKey(zone, now));
    return next;
  }

  const error = new Error("unrecognized_sync_payload");
  error.code = "unrecognized_sync_payload";
  throw error;
}

function zonedNoon(year, month, day, tz) {
  // Approximate a timestamp that still falls on the intended local calendar day.
  const guess = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const parts = getZonedParts(guess, tz);
  if (parts.year === year && parts.month === month && parts.day === day) return guess;
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0) - (parts.hour - 12) * 3600000);
}

export function setSnooze(state, minutes, now = new Date()) {
  const next = normalizeState(state);
  const mins = parseInteger(minutes, 30, 1, 24 * 60);
  next.snooze_until = new Date(now.getTime() + mins * 60000).toISOString();
  return next;
}

export function clearSnooze(state) {
  const next = normalizeState(state);
  next.snooze_until = null;
  return next;
}

export function isSnoozed(state, now = new Date()) {
  if (!state?.snooze_until) return false;
  return new Date(state.snooze_until).getTime() > now.getTime();
}

export function dayTotal(state, tz, now = new Date()) {
  const key = todayKey(tz, now);
  return Math.max(0, Math.round(Number(state?.days?.[key]?.total_ml) || 0));
}

export function lastDrinkAt(state, tz, now = new Date()) {
  const key = todayKey(tz, now);
  return state?.days?.[key]?.last_drink_at || null;
}

export function computeStreak(state, { tz, goalMl, now = new Date() } = {}) {
  const zone = resolveTimeZone(tz || state?.tz || HYDRATION_DEFAULTS.tz);
  const goal = clampMl(goalMl ?? state?.goal_ml, HYDRATION_DEFAULTS.goal_ml, 250, 10000);
  const today = todayKey(zone, now);
  const todayMet = dayTotal(state, zone, now) >= goal;
  let cursor = todayMet ? today : addDaysToKey(today, -1);
  let streak = 0;
  for (let i = 0; i < HYDRATION_DEFAULTS.history_days; i += 1) {
    const total = Math.max(0, Math.round(Number(state?.days?.[cursor]?.total_ml) || 0));
    if (total < goal) break;
    streak += 1;
    cursor = addDaysToKey(cursor, -1);
  }
  return {
    streak,
    today_met: todayMet,
    today,
    goal_ml: goal,
  };
}

export function expectedPaceMl(settings, goalMl, now = new Date()) {
  const schedule = evaluateSchedule({ ...settings, test: false }, now);
  if (!schedule.active) return 0;
  const start = settings.startMinutes;
  const end = settings.endMinutes;
  const minutes = schedule.parts.minutes;
  let duration;
  let elapsed;
  if (start === end) {
    duration = 1440;
    elapsed = minutes;
  } else if (start < end) {
    duration = end - start;
    elapsed = Math.min(duration, Math.max(0, minutes - start));
  } else if (minutes >= start) {
    duration = 1440 - start + end;
    elapsed = minutes - start;
  } else {
    duration = 1440 - start + end;
    elapsed = 1440 - start + minutes;
  }
  if (duration <= 0) return 0;
  return Math.round((goalMl * elapsed) / duration);
}

export function evaluateSmartSkip(state, settings, now = new Date(), query = {}) {
  const tracking = Boolean(state?.tracking_active);
  const explicit = query.smart_skip;
  const enabled = explicit === undefined || explicit === null || explicit === ""
    ? tracking
    : parseBool(explicit, tracking);
  if (!enabled) {
    return { enabled: false, skip: false, reason: null };
  }
  if (isSnoozed(state, now)) {
    return { enabled: true, skip: true, reason: "snoozed" };
  }
  const tz = settings.tz || state?.tz;
  const goal = clampMl(query.goal_ml ?? state?.goal_ml, HYDRATION_DEFAULTS.goal_ml, 250, 10000);
  const total = dayTotal(state, tz, now);
  if (total >= goal) {
    return { enabled: true, skip: true, reason: "goal_met", total_ml: total, goal_ml: goal };
  }
  const last = lastDrinkAt(state, tz, now);
  const recentMinutes = parseInteger(query.recent_minutes, Math.max(settings.interval || 60, HYDRATION_DEFAULTS.recent_minutes), 5, 240);
  if (last && now.getTime() - new Date(last).getTime() <= recentMinutes * 60000) {
    return { enabled: true, skip: true, reason: "recent_drink", total_ml: total, goal_ml: goal };
  }
  const schedule = evaluateSchedule({ ...settings, test: false }, now);
  if (schedule.active) {
    const expected = expectedPaceMl(settings, goal, now);
    if (total >= expected) {
      return { enabled: true, skip: true, reason: "on_track", total_ml: total, goal_ml: goal, expected_ml: expected };
    }
    return { enabled: true, skip: false, reason: "behind", total_ml: total, goal_ml: goal, expected_ml: expected };
  }
  return { enabled: true, skip: false, reason: "quiet", total_ml: total, goal_ml: goal };
}

export function progressLevel(totalMl, goalMl) {
  const goal = Math.max(1, Number(goalMl) || HYDRATION_DEFAULTS.goal_ml);
  const ratio = Math.max(0, Number(totalMl) || 0) / goal;
  if (ratio <= 0) return "empty";
  if (ratio < 0.25) return "low";
  if (ratio < 0.5) return "mid";
  if (ratio < 1) return "high";
  return "goal";
}

export function resolveProgressIcon({ totalMl, goalMl, due = false, iconStyle = "gif", override = null } = {}) {
  if (override) return override;
  const level = due ? "drop" : progressLevel(totalMl, goalMl);
  if (String(iconStyle).toLowerCase() === "id") {
    return LAMETRIC_ICON_IDS[level] || LAMETRIC_ICON_IDS.drop;
  }
  if (due) return ICONS.drop;
  return ICONS[level] || ICONS.drop;
}

export function slotKey(settings, now = new Date()) {
  const schedule = evaluateSchedule({ ...settings, test: false }, now);
  const key = todayKey(settings.tz, now);
  return `${key}T${String(schedule.slotStartMinutes).padStart(4, "0")}`;
}

export function drankSinceSlot(state, settings, now = new Date()) {
  const last = lastDrinkAt(state, settings.tz, now);
  if (!last) return false;
  const schedule = evaluateSchedule({ ...settings, test: false }, now);
  const parts = schedule.parts;
  const slotMinutes = schedule.slotStartMinutes;
  const lastParts = getZonedParts(new Date(last), settings.tz);
  if (dateKeyFromParts(lastParts) !== dateKeyFromParts(parts)) return false;
  return lastParts.minutes >= slotMinutes;
}

export function evaluateNudge(state, query = {}, now = new Date()) {
  const settings = parseSettings({ mode: "schedule", ...query, test: "false" });
  const normalized = normalizeState(state);
  applyConfig(normalized, query);
  const schedule = evaluateSchedule(settings, now);
  const skip = evaluateSmartSkip(normalized, settings, now, { ...query, smart_skip: query.smart_skip ?? (normalized.tracking_active ? "1" : "0") });
  const snoozed = isSnoozed(normalized, now);
  const drank = drankSinceSlot(normalized, settings, now);
  const repeatMinutes = parseInteger(query.repeat, HYDRATION_DEFAULTS.repeat_minutes, 5, 180);
  const currentSlot = slotKey(settings, now);
  const lastNudgeAt = normalized.last_nudge_at ? new Date(normalized.last_nudge_at) : null;
  const sameSlot = normalized.last_nudge_slot === currentSlot;
  const repeatDue = !lastNudgeAt || now.getTime() - lastNudgeAt.getTime() >= repeatMinutes * 60000;
  const total = dayTotal(normalized, settings.tz, now);
  const streak = computeStreak(normalized, { tz: settings.tz, goalMl: normalized.goal_ml, now });

  let due = false;
  let reason = "idle";
  if (!schedule.active) {
    reason = "quiet";
  } else if (snoozed) {
    reason = "snoozed";
  } else if (skip.skip) {
    reason = skip.reason;
  } else if (drank) {
    reason = "logged_this_slot";
  } else if (!sameSlot || repeatDue) {
    due = true;
    reason = sameSlot ? "repeat" : "slot";
  } else {
    reason = "waiting_repeat";
  }

  return {
    due,
    reason,
    snoozed,
    skip,
    drank_this_slot: drank,
    slot: currentSlot,
    repeat_minutes: repeatMinutes,
    total_ml: total,
    goal_ml: normalized.goal_ml,
    glass_ml: normalized.glass_ml,
    streak: streak.streak,
    schedule_state: schedule.state,
    last_nudge_at: normalized.last_nudge_at,
    snooze_until: normalized.snooze_until,
    tracking_active: normalized.tracking_active,
  };
}

export function markNudged(state, query = {}, now = new Date()) {
  const next = normalizeState(state);
  const settings = parseSettings({ mode: "schedule", ...query, test: "false" });
  next.last_nudge_at = now.toISOString();
  next.last_nudge_slot = slotKey(settings, now);
  return next;
}

export function publicStatus(state, query = {}, now = new Date()) {
  const settings = parseSettings({ mode: "schedule", ...query, test: "false" });
  const normalized = normalizeState(state);
  applyConfig(normalized, query);
  const total = dayTotal(normalized, settings.tz, now);
  const streak = computeStreak(normalized, { tz: settings.tz, goalMl: normalized.goal_ml, now });
  const skip = evaluateSmartSkip(normalized, settings, now, query);
  const nudge = evaluateNudge(normalized, query, now);
  return {
    ok: true,
    tracking_active: normalized.tracking_active,
    tz: settings.tz,
    date: todayKey(settings.tz, now),
    total_ml: total,
    goal_ml: normalized.goal_ml,
    glass_ml: normalized.glass_ml,
    remaining_ml: Math.max(0, normalized.goal_ml - total),
    progress: Math.min(1, total / Math.max(1, normalized.goal_ml)),
    level: progressLevel(total, normalized.goal_ml),
    streak: streak.streak,
    today_met: streak.today_met,
    last_drink_at: lastDrinkAt(normalized, settings.tz, now),
    snooze_until: normalized.snooze_until,
    snoozed: isSnoozed(normalized, now),
    smart_skip: skip,
    nudge,
    storage: null,
  };
}

export async function readState(store = createStore()) {
  return normalizeState(await store.get());
}

export async function writeState(state, store = createStore()) {
  return store.set(normalizeState(state));
}
