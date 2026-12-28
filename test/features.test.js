import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.js";
import { resetMemoryStore } from "../src/store.js";
import { buildIndicatorPayload } from "../src/reminder.js";
import { buildLocalBody, statusUrl } from "../scripts/local-lametric-nudge.mjs";
import { dispatchApi } from "../src/http.js";
import { createStore } from "../src/store.js";

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

describe("hydration HTTP features", () => {
  let server;
  let port;

  before(async () => {
    resetMemoryStore();
    server = createAppServer();
    port = await listen(server);
  });

  beforeEach(() => resetMemoryStore());

  after(async () => {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it("syncs Health Connect totals and deltas through /api/sync and /api/intake", async () => {
    const total = await fetch(`http://127.0.0.1:${port}/api/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ total_ml: 1000, tz: "Europe/London" }),
    });
    assert.equal((await total.json()).total_ml, 1000);

    const stamp = new Date().toISOString();
    const delta = await fetch(`http://127.0.0.1:${port}/api/intake`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timestamp: stamp,
        app_version: "1.9",
        timezone: "UTC",
        hydration: [{ liters: 0.25, start_time: stamp, end_time: stamp, metadata: { id: "a" } }],
      }),
    });
    const deltaBody = await delta.json();
    assert.equal(deltaBody.total_ml, 1250);
  });

  it("enforces optional token auth", async () => {
    const store = createStore({ env: {} });
    const denied = await dispatchApi(
      { method: "GET", pathname: "/api/status", query: {}, headers: {}, body: {} },
      { store, env: { WATER_API_TOKEN: "secret" } },
    );
    assert.equal(denied.status, 401);
    const allowed = await dispatchApi(
      { method: "GET", pathname: "/api/status", query: { token: "secret" }, headers: {}, body: {} },
      { store, env: { WATER_SYNC_TOKEN: "secret" } },
    );
    assert.equal(allowed.status, 200);
  });

  it("snoozes nudges and reports dry-run push state", async () => {
    await fetch(`http://127.0.0.1:${port}/api/snooze?minutes=30`, { method: "POST" });
    const nudge = await fetch(`http://127.0.0.1:${port}/api/nudge?dry_run=1&mode=schedule&start_time=00:00&end_time=23:59&smart_skip=0`);
    const body = await nudge.json();
    assert.equal(body.due, false);
    assert.equal(body.reason, "snoozed");
  });

  it("keeps idle=hold slot text stable when a goal frame is added", () => {
    const hydration = {
      tracking_active: true,
      total_ml: 500,
      goal_ml: 2000,
      streak: 3,
      skip: { skip: false },
    };
    const first = buildIndicatorPayload({ mode: "schedule", show_goal: "1", show_streak: "1", smart_skip: "0" }, new Date("2026-01-15T08:30:00Z"), hydration);
    const second = buildIndicatorPayload({ mode: "schedule", show_goal: "1", show_streak: "1", smart_skip: "0" }, new Date("2026-01-15T08:31:00Z"), hydration);
    assert.equal(first.frames[0].text, "DRINK 08:00");
    assert.equal(second.frames[0].text, "DRINK 08:00");
    assert.equal(first.frames[1].goalData.current, 500);
    assert.equal(first.frames[2].text, "3D STREAK");
    assert.equal(first.sound, undefined);
  });

  it("shows on-track frames when smart skip is active", () => {
    const payload = buildIndicatorPayload(
      { mode: "schedule", smart_skip: "1" },
      new Date("2026-01-15T08:30:00Z"),
      {
        tracking_active: true,
        total_ml: 800,
        goal_ml: 2000,
        streak: 1,
        skip: { skip: true, reason: "on_track" },
      },
    );
    assert.equal(payload.frames[0].text, "ON TRACK");
  });
});

describe("local LaMetric nudge helper", () => {
  it("builds a LAN notification with optional sound", () => {
    const body = buildLocalBody({ frames: [{ icon: "a482", text: "DRINK WATER" }] }, { sound: "water2", chime: "true" });
    assert.equal(body.priority, "warning");
    assert.equal(body.model.sound.id, "water2");
    const silent = buildLocalBody({ frames: [{ icon: "a482", text: "DRINK WATER" }] }, { chime: "false" });
    assert.equal(silent.model.sound, undefined);
  });

  it("builds a dry-run status URL", () => {
    const url = statusUrl("https://water-reminder-lametric.vercel.app", "abc");
    assert.equal(url.pathname, "/api/nudge");
    assert.equal(url.searchParams.get("dry_run"), "1");
    assert.equal(url.searchParams.get("token"), "abc");
  });
});
