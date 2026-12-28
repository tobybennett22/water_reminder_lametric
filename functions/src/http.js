import { authorizeRequest } from "./auth.js";
import {
  addDelta,
  applyConfig,
  applySync,
  clearSnooze,
  computeStreak,
  dayTotal,
  evaluateNudge,
  evaluateSmartSkip,
  logGlass,
  markNudged,
  parseSyncPayload,
  publicStatus,
  readState,
  resetToday,
  setSnooze,
  undoLast,
  writeState,
} from "./hydration.js";
import { buildPushRequestBody, sendCloudPush } from "./notify.js";
import { buildReminderFromQuery, normalizeQuery, parseSettings } from "./reminder.js";
import { createStore, storageBackend } from "./store.js";

export const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, X-Water-Token, X-Api-Key, X-Water-Sync-Token",
  "Cache-Control": "no-store",
};

export function corsPreflight() {
  return {
    status: 204,
    headers: JSON_HEADERS,
    body: "",
  };
}

export function healthPayload(env = process.env) {
  return {
    ok: true,
    service: "water-reminder-lametric",
    storage: storageBackend(env),
  };
}

function jsonResult(status, payload) {
  return {
    status,
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  };
}

function unauthorized() {
  return jsonResult(401, { ok: false, error: "unauthorized" });
}

function methodNotAllowed() {
  return jsonResult(405, { ok: false, error: "method_not_allowed" });
}

function normalizePath(pathname) {
  const path = String(pathname || "/").replace(/\/+$/, "") || "/";
  return path;
}

function mergedQuery(query, body) {
  const params = { ...normalizeQuery(query) };
  if (body && typeof body === "object" && !Array.isArray(body)) {
    for (const [key, value] of Object.entries(body)) {
      if (value === undefined || value === null || typeof value === "object") continue;
      if (params[key] === undefined) params[key] = value;
    }
  }
  return params;
}

async function loadHydrationContext(query, now, store) {
  const settings = parseSettings(query);
  const state = await readState(store);
  applyConfig(state, query);
  const skipQuery = {
    ...query,
    smart_skip: settings.smartSkip ?? (state.tracking_active ? "1" : "0"),
  };
  const skip = evaluateSmartSkip(state, settings, now, skipQuery);
  const streak = computeStreak(state, { tz: settings.tz, goalMl: state.goal_ml, now });
  return {
    state,
    settings,
    hydration: {
      tracking_active: state.tracking_active,
      total_ml: dayTotal(state, settings.tz, now),
      goal_ml: state.goal_ml,
      streak: streak.streak,
      skip,
      show_goal: settings.showGoal,
      show_streak: settings.showStreak,
    },
  };
}

export async function handleLametricQuery(query, now = new Date(), { store = createStore(), env = process.env } = {}) {
  const settings = parseSettings(query);
  let hydration = null;
  if (!settings.test) {
    try {
      const loaded = await loadHydrationContext(query, now, store);
      if (
        loaded.state.tracking_active
        || settings.showGoal
        || settings.showStreak
        || settings.smartSkip !== undefined
      ) {
        hydration = loaded.hydration;
      }
    } catch {
      hydration = null;
    }
  }
  return {
    status: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify(buildReminderFromQuery(query, now, hydration)),
  };
}

export function handleHealth(env = process.env) {
  return {
    status: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify(healthPayload(env)),
  };
}

async function handleLog(request, now, store, env) {
  if (!authorizeRequest(request, env).ok) return unauthorized();
  const query = mergedQuery(request.query, request.body);
  const action = String(query.action || query.op || "log").trim().toLowerCase();
  let state = await readState(store);
  applyConfig(state, query);
  if (action === "status" || action === "get" || action === "read") {
    const status = publicStatus(state, query, now);
    status.storage = store.backend;
    return jsonResult(200, status);
  }
  if (action === "undo") state = undoLast(state, { tz: query.tz, now });
  else if (action === "reset") state = resetToday(state, { tz: query.tz, now });
  else state = logGlass(state, { ml: query.ml || query.glass_ml, tz: query.tz, now, source: "button" });
  await writeState(state, store);
  const status = publicStatus(state, query, now);
  status.storage = store.backend;
  status.action = action === "undo" || action === "reset" ? action : "log";
  return jsonResult(200, status);
}

async function handleSync(request, now, store, env) {
  if (!authorizeRequest(request, env).ok) return unauthorized();
  const query = mergedQuery(request.query, request.body);
  if (String(query.action || "").toLowerCase() === "status") {
    const state = await readState(store);
    const status = publicStatus(state, query, now);
    status.storage = store.backend;
    return jsonResult(200, status);
  }
  const parsed = parseSyncPayload(request.body && Object.keys(request.body).length ? request.body : query, query);
  if (parsed.kind === "unknown") {
    if (request.method === "GET" && !query.total_ml && !query.delta_ml && !query.liters && !query.ml) {
      const state = await readState(store);
      const status = publicStatus(state, query, now);
      status.storage = store.backend;
      return jsonResult(200, status);
    }
    return jsonResult(400, { ok: false, error: "unrecognized_sync_payload" });
  }
  let state = await readState(store);
  applyConfig(state, query);
  try {
    state = applySync(state, parsed, { tz: query.tz || parsed.timezone, now });
  } catch (error) {
    return jsonResult(400, { ok: false, error: error.code || "sync_failed", message: error.message });
  }
  await writeState(state, store);
  const status = publicStatus(state, query, now);
  status.storage = store.backend;
  status.sync = parsed.kind;
  return jsonResult(200, status);
}

async function handleSnooze(request, now, store, env) {
  if (!authorizeRequest(request, env).ok) return unauthorized();
  const query = mergedQuery(request.query, request.body);
  let state = await readState(store);
  if (parseClear(query)) state = clearSnooze(state);
  else state = setSnooze(state, query.minutes ?? query.mins ?? 30, now);
  await writeState(state, store);
  const status = publicStatus(state, query, now);
  status.storage = store.backend;
  return jsonResult(200, status);
}

function parseClear(query) {
  const action = String(query.action || "").toLowerCase();
  return action === "clear" || action === "cancel" || query.minutes === "0" || query.clear === "1";
}

async function handleNudge(request, now, store, env, fetchImpl) {
  if (!authorizeRequest(request, env).ok) return unauthorized();
  const query = mergedQuery(request.query, request.body);
  const dryRun = ["1", "true", "yes"].includes(String(query.dry_run || query.dryRun || "").toLowerCase());
  const markOnly = String(query.mark || "") === "1";
  let state = await readState(store);
  applyConfig(state, query);
  const evaluation = evaluateNudge(state, query, now);
  const status = publicStatus(state, query, now);
  const result = {
    ok: true,
    ...evaluation,
    status,
    pushed: false,
    storage: store.backend,
  };

  if (markOnly) {
    if (evaluation.due) {
      state = markNudged(state, query, now);
      await writeState(state, store);
      result.marked = true;
    }
    return jsonResult(200, result);
  }

  const shouldSend = evaluation.due && !dryRun && env.LAMETRIC_PUSH_URL && env.LAMETRIC_ACCESS_TOKEN;
  if (shouldSend) {
    const body = buildPushRequestBody(env.LAMETRIC_PUSH_URL, query, status);
    const pushed = await sendCloudPush({
      url: env.LAMETRIC_PUSH_URL,
      token: env.LAMETRIC_ACCESS_TOKEN,
      body,
      fetchImpl,
    });
    result.pushed = Boolean(pushed.sent);
    result.push = pushed;
    if (pushed.sent) {
      state = markNudged(state, query, now);
      await writeState(state, store);
    }
  } else if (evaluation.due && dryRun) {
    result.preview = buildPushRequestBody(env.LAMETRIC_PUSH_URL || "https://developer.lametric.com/api/v1/dev/widget/update/example/1", query, status);
  }

  return jsonResult(200, result);
}

async function handleStatus(request, now, store, env) {
  if (!authorizeRequest(request, env).ok) return unauthorized();
  const query = mergedQuery(request.query, request.body);
  const state = await readState(store);
  applyConfig(state, query);
  const status = publicStatus(state, query, now);
  status.storage = store.backend;
  return jsonResult(200, status);
}

export async function dispatchApi(request, { store = createStore(request.storeOptions), env = process.env, fetchImpl = fetch, now = new Date() } = {}) {
  const method = String(request.method || "GET").toUpperCase();
  if (method === "OPTIONS") return corsPreflight();

  const path = normalizePath(request.pathname || request.path || "/");
  const query = request.query || {};
  const body = request.body || {};
  const normalized = { ...request, query, body, method };

  if (path === "/health" || path === "/api/health") {
    return handleHealth(env);
  }

  if (path === "/api/lametric") {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed();
    return handleLametricQuery(query, now, { store, env });
  }

  const writePaths = new Set([
    "/api/log",
    "/api/action",
    "/api/drink",
    "/api/sync",
    "/api/intake",
    "/api/snooze",
    "/api/nudge",
    "/api/push",
    "/api/status",
  ]);
  if (!writePaths.has(path)) {
    return jsonResult(404, { error: "not_found" });
  }
  if (method !== "GET" && method !== "POST" && method !== "HEAD") return methodNotAllowed();

  if (path === "/api/log" || path === "/api/action" || path === "/api/drink") {
    return handleLog(normalized, now, store, env);
  }
  if (path === "/api/sync" || path === "/api/intake") {
    return handleSync(normalized, now, store, env);
  }
  if (path === "/api/snooze") {
    return handleSnooze(normalized, now, store, env);
  }
  if (path === "/api/nudge" || path === "/api/push") {
    return handleNudge(normalized, now, store, env, fetchImpl);
  }
  if (path === "/api/status") {
    return handleStatus(normalized, now, store, env);
  }
  return jsonResult(404, { error: "not_found" });
}

export function applyNodeResponse(res, result) {
  res.writeHead(result.status, result.headers);
  res.end(result.body);
}

export { addDelta };
