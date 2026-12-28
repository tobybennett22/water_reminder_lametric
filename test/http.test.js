import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.js";
import handler from "../api/lametric.js";
import healthHandler from "../api/health.js";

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

describe("HTTP endpoints", () => {
  let server;
  let port;

  before(async () => {
    server = createAppServer();
    port = await listen(server);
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
});

describe("Vercel handlers", () => {
  it("returns indicator JSON from api/lametric.js", () => {
    const res = mockRes();
    handler({ method: "GET", query: { test: "true", sound: "bicycle" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["Access-Control-Allow-Origin"], "*");
    const payload = JSON.parse(res.body);
    assert.deepEqual(Object.keys(payload), ["frames"]);
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.equal(payload.sound, undefined);
  });

  it("returns the due reminder from api/lametric.js with an empty query", () => {
    const res = mockRes();
    handler({ method: "GET", query: {} }, res);
    assert.equal(res.statusCode, 200);
    const payload = JSON.parse(res.body);
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.deepEqual(Object.keys(payload), ["frames"]);
  });

  it("returns scheduled frames from api/lametric.js for mode=schedule", () => {
    const res = mockRes();
    handler({ method: "GET", query: { mode: "schedule" } }, res);
    assert.equal(res.statusCode, 200);
    const payload = JSON.parse(res.body);
    assert.deepEqual(Object.keys(payload), ["frames"]);
    assert.ok(
      payload.frames[0].text === "OFF HOURS" || /^DRINK \d{2}:\d{2}$/.test(payload.frames[0].text),
    );
  });

  it("returns health JSON from api/health.js", () => {
    const res = mockRes();
    healthHandler({ method: "GET" }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).ok, true);
  });
});
