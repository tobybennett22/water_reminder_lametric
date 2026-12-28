import { normalizeQuery } from "./reminder.js";

export function configuredTokens(env = process.env) {
  return [env.WATER_API_TOKEN, env.WATER_SYNC_TOKEN, env.CRON_SECRET]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

export function extractRequestToken({ query, headers } = {}) {
  const params = normalizeQuery(query);
  if (params.token) return String(params.token).trim();
  if (params.api_token) return String(params.api_token).trim();
  const headerMap = headers || {};
  const get = (name) => {
    if (typeof headerMap.get === "function") return headerMap.get(name);
    const key = Object.keys(headerMap).find((item) => item.toLowerCase() === name.toLowerCase());
    return key ? headerMap[key] : "";
  };
  const authorization = String(get("authorization") || "");
  const bearer = authorization.match(/^Bearer\s+(.+)$/i);
  if (bearer) return bearer[1].trim();
  const custom = get("x-water-token") || get("x-api-key") || get("x-water-sync-token");
  return custom ? String(custom).trim() : "";
}

export function authorizeRequest(request, env = process.env) {
  const tokens = configuredTokens(env);
  if (!tokens.length) return { ok: true, required: false };
  const provided = extractRequestToken(request);
  if (provided && tokens.includes(provided)) return { ok: true, required: true };
  return { ok: false, required: true };
}
