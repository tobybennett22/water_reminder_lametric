import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.js";
import handler from "../api/lametric.js";
import healthHandler from "../api/health.js";
import { resetMemoryStore } from "../src/store.js";

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: "",
    writeHead(status, headers) {
      this.statusCode = status;
      this.headers = headers;
    },
    end(body) {
      this.body = body ?? "";
    },
  };
}

async function invoke(handlerFn, req) {
  const res = mockRes();
  await handlerFn({
    headers: { host: "localhost" },
    ...req,
  }, res);
  return res;
}

describe("HTTP endpoints", () => {
  let server;
  let port;

  before(async () => {
    resetMemoryStore();
    server = createAppServer();
    port = await listen(server);
  });

  beforeEach(() => {
    resetMemoryStore();
  });

  after(async () => {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it("returns 200 JSON with CORS and Content-Type headers", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/api/lametric?test=true&chime=true`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/json/);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    const payload = await response.json();
    assert.ok(Array.isArray(payload.frames));
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.deepEqual(Object.keys(payload), ["frames"]);
    assert.equal(payload.sound, undefined);
  });

  it("returns the due reminder when called with no query parameters", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/api/lametric`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.deepEqual(Object.keys(payload), ["frames"]);
  });

  it("omits notification-only fields even when chime is on", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/api/lametric?test=true&chime=true`);
    const payload = await response.json();
    assert.equal(payload.sound, undefined);
    assert.equal(payload.frames[0].text, "DRINK WATER");
  });

  it("serves a health check", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/json/);
    const payload = await response.json();
    assert.equal(payload.ok, true);
  });

  it("serves the preview page", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/preview`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    const html = await response.text();
    assert.match(html, /LaMetric Time Water Reminder/);
    assert.match(html, /mode=schedule/);
    assert.match(html, /Hold slot DRINK HH:MM/);
    assert.match(html, /Static HYDRATED/);
    assert.match(html, /Countdown NEXT MM/);
    assert.match(html, /Health Connect Webhook/);
    assert.match(html, /com.hcwebhook.app/);
  });

  it("holds the current reminder slot unless static or countdown idle is requested", async () => {
    const hold = await fetch(`http://127.0.0.1:${port}/api/lametric?mode=schedule&start_time=00:00&end_time=23:59&window=1`);
    const holdPayload = await hold.json();
    assert.match(holdPayload.frames[0].text, /^DRINK \d{2}:\d{2}$/);

    const idle = await fetch(`http://127.0.0.1:${port}/api/lametric?mode=schedule&idle=static&start_time=00:00&end_time=23:59&window=1`);
    const idlePayload = await idle.json();
    assert.ok(["DRINK WATER", "HYDRATED"].includes(idlePayload.frames[0].text));

    const countdown = await fetch(`http://127.0.0.1:${port}/api/lametric?mode=schedule&idle=countdown&start_time=00:00&end_time=23:59&window=1`);
    const countdownPayload = await countdown.json();
    if (countdownPayload.frames[0].text !== "DRINK WATER") {
      assert.match(countdownPayload.frames[0].text, /^NEXT \d+M$/);
    }
  });

  it("logs a glass from GET and POST and then shows a goal frame", async () => {
    const logged = await fetch(`http://127.0.0.1:${port}/api/log?glass_ml=250&tz=Europe/London`);
    assert.equal(logged.status, 200);
    const loggedBody = await logged.json();
    assert.equal(loggedBody.total_ml, 250);

    const posted = await fetch(`http://127.0.0.1:${port}/api/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ glass_ml: 250, tz: "Europe/London" }),
    });
    assert.equal((await posted.json()).total_ml, 500);

    const frames = await fetch(`http://127.0.0.1:${port}/api/lametric?mode=schedule&show_goal=1&smart_skip=0&start_time=00:00&end_time=23:59`);
    const payload = await frames.json();
    assert.equal(payload.sound, undefined);
    assert.ok(payload.frames.some((frame) => frame.goalData && frame.goalData.unit === "ml"));
    assert.equal(payload.frames.find((frame) => frame.goalData).goalData.current, 500);
  });
});

describe("Vercel handlers", () => {
  beforeEach(() => {
    resetMemoryStore();
  });

  it("returns indicator JSON from api/lametric.js", async () => {
    const res = await invoke(handler, { method: "GET", url: "/api/lametric?test=true&sound=bicycle", query: { test: "true", sound: "bicycle" } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["Access-Control-Allow-Origin"], "*");
    const payload = JSON.parse(res.body);
    assert.deepEqual(Object.keys(payload), ["frames"]);
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.equal(payload.sound, undefined);
  });

  it("returns the due reminder from api/lametric.js with an empty query", async () => {
    const res = await invoke(handler, { method: "GET", url: "/api/lametric", query: {} });
    assert.equal(res.statusCode, 200);
    const payload = JSON.parse(res.body);
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.deepEqual(Object.keys(payload), ["frames"]);
  });

  it("returns scheduled frames from api/lametric.js for mode=schedule", async () => {
    const res = await invoke(handler, { method: "GET", url: "/api/lametric?mode=schedule", query: { mode: "schedule" } });
    assert.equal(res.statusCode, 200);
    const payload = JSON.parse(res.body);
    assert.deepEqual(Object.keys(payload), ["frames"]);
    assert.ok(
      payload.frames[0].text === "OFF HOURS" || /^DRINK \d{2}:\d{2}$/.test(payload.frames[0].text),
    );
  });

  it("returns health JSON from api/health.js", async () => {
    const res = await invoke(healthHandler, { method: "GET", url: "/api/health", query: {} });
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).ok, true);
  });
});
