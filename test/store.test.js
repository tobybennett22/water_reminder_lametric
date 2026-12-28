import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createStore, resetMemoryStore, resolveRedisConfig, storageBackend } from "../src/store.js";

describe("storage adapter", () => {
  beforeEach(() => {
    resetMemoryStore();
  });

  it("falls back to memory when Redis env vars are missing", async () => {
    assert.equal(resolveRedisConfig({}), null);
    assert.equal(storageBackend({}), "memory");
    const store = createStore({ env: {} });
    assert.equal(store.backend, "memory");
    assert.equal(await store.get(), null);
    await store.set({ total: 250 });
    assert.deepEqual(await store.get(), { total: 250 });
  });

  it("accepts Upstash and Vercel KV env names", () => {
    assert.deepEqual(
      resolveRedisConfig({ UPSTASH_REDIS_REST_URL: "https://example.upstash.io/", UPSTASH_REDIS_REST_TOKEN: "abc" }),
      { url: "https://example.upstash.io", token: "abc" },
    );
    assert.deepEqual(
      resolveRedisConfig({ KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "xyz" }),
      { url: "https://kv.example", token: "xyz" },
    );
  });

  it("reads and writes JSON through the Redis REST API", async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
      calls.push({ url, body: JSON.parse(options.body), auth: options.headers.Authorization });
      const command = JSON.parse(options.body);
      if (command[0] === "GET") {
        return { ok: true, json: async () => ({ result: JSON.stringify({ glass_ml: 250 }) }) };
      }
      return { ok: true, json: async () => ({ result: "OK" }) };
    };
    const store = createStore({
      env: { UPSTASH_REDIS_REST_URL: "https://redis.example", UPSTASH_REDIS_REST_TOKEN: "token" },
      fetchImpl,
    });
    assert.equal(store.backend, "redis");
    await store.set({ glass_ml: 300 });
    const value = await store.get();
    assert.deepEqual(value, { glass_ml: 250 });
    assert.equal(calls[0].auth, "Bearer token");
    assert.equal(calls[0].body[0], "SET");
    assert.equal(calls[1].body[0], "GET");
  });
});
