/**
 * Persistent key-value adapter.
 * Uses Upstash Redis / Vercel KV REST when env vars are present,
 * otherwise a process-local memory map for local dev, tests, and zero-config deploys.
 */

const STATE_KEY = "water:hydration:v1";

const memory = new Map();

export function resetMemoryStore() {
  memory.clear();
}

export function resolveRedisConfig(env = process.env) {
  const url = String(env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || "").trim();
  const token = String(env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || "").trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

export function storageBackend(env = process.env) {
  return resolveRedisConfig(env) ? "redis" : "memory";
}

async function redisCommand(config, command, fetchImpl = fetch) {
  const response = await fetchImpl(config.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload?.error || payload?.message || response.statusText;
    throw new Error(`Redis REST ${command[0]} failed: ${detail}`);
  }
  return payload.result;
}

export function createStore({ env = process.env, fetchImpl = fetch, key = STATE_KEY } = {}) {
  const redis = resolveRedisConfig(env);

  return {
    backend: redis ? "redis" : "memory",
    key,
    async get() {
      if (!redis) {
        return memory.has(key) ? memory.get(key) : null;
      }
      const result = await redisCommand(redis, ["GET", key], fetchImpl);
      if (result == null) return null;
      if (typeof result === "object") return result;
      try {
        return JSON.parse(String(result));
      } catch {
        return null;
      }
    },
    async set(value) {
      if (!redis) {
        memory.set(key, value);
        return value;
      }
      await redisCommand(redis, ["SET", key, JSON.stringify(value)], fetchImpl);
      return value;
    },
  };
}

export async function loadJson(store = createStore()) {
  return store.get();
}

export async function saveJson(value, store = createStore()) {
  return store.set(value);
}
