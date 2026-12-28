import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildIndicatorPayload,
  evaluateSchedule,
  getZonedParts,
  parseDays,
  parseSettings,
  resolveTimeZone,
  normalizeQuery,
} from "../src/reminder.js";

describe("timezone and DST", () => {
  it("evaluates Europe/London in winter as GMT", () => {
    const parts = getZonedParts(new Date("2026-01-15T08:30:00Z"), "Europe/London");
    assert.equal(parts.hour, 8);
    assert.equal(parts.minute, 30);
    assert.equal(parts.weekday, "thu");
  });

  it("evaluates Europe/London in summer as BST", () => {
    const parts = getZonedParts(new Date("2026-07-15T07:30:00Z"), "Europe/London");
    assert.equal(parts.hour, 8);
    assert.equal(parts.minute, 30);
  });

  it("evaluates UTC without offset", () => {
    const parts = getZonedParts(new Date("2026-07-15T07:30:00Z"), "UTC");
    assert.equal(parts.hour, 7);
    assert.equal(parts.minute, 30);
  });

  it("falls back to Europe/London for an invalid timezone", () => {
    assert.equal(resolveTimeZone("Not/AZone"), "Europe/London");
    const parts = getZonedParts(new Date("2026-01-15T08:30:00Z"), "Not/AZone");
    assert.equal(parts.timeZone, "Europe/London");
    assert.equal(parts.hour, 8);
  });
});

describe("active hours and days", () => {
  it("treats start_time as inclusive and end_time as exclusive", () => {
    const settings = parseSettings({ test: "false" });
    const atStart = evaluateSchedule(settings, new Date("2026-01-15T08:00:00Z"));
    const beforeStart = evaluateSchedule(settings, new Date("2026-01-15T07:59:00Z"));
    const lastActive = evaluateSchedule(settings, new Date("2026-01-15T20:59:00Z"));
    const atEnd = evaluateSchedule(settings, new Date("2026-01-15T21:00:00Z"));
    assert.equal(atStart.active, true);
    assert.equal(atStart.due, true);
    assert.equal(beforeStart.state, "quiet");
    assert.equal(lastActive.active, true);
    assert.equal(atEnd.state, "quiet");
  });

  it("honours all, weekdays, weekends, and custom day lists", () => {
    assert.deepEqual(parseDays("all"), ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
    assert.deepEqual(parseDays("weekdays"), ["mon", "tue", "wed", "thu", "fri"]);
    assert.deepEqual(parseDays("weekends"), ["sat", "sun"]);
    assert.deepEqual(parseDays("mon,wed,fri"), ["mon", "wed", "fri"]);

    const saturday = new Date("2026-01-17T10:00:00Z");
    assert.equal(evaluateSchedule(parseSettings({ test: "false", days: "weekdays" }), saturday).state, "quiet");
    assert.equal(evaluateSchedule(parseSettings({ test: "false", days: "weekends" }), saturday).active, true);
    assert.equal(evaluateSchedule(parseSettings({ test: "false", days: "sat,sun" }), saturday).active, true);
    assert.equal(evaluateSchedule(parseSettings({ test: "false", days: "all" }), saturday).active, true);
  });
});

describe("chime, sound, and test mode", () => {
  const dueNow = new Date("2026-01-15T08:02:00Z");
  const waitingNow = new Date("2026-01-15T08:30:00Z");

  it("returns Indicator App frames without a notification sound object", () => {
    const due = buildIndicatorPayload({ test: "false", chime: "true", sound: "water2" }, dueNow);
    assert.deepEqual(Object.keys(due), ["frames"]);
    assert.equal(due.sound, undefined);
    assert.equal(due.frames[0].text, "DRINK 08:00");
    assert.equal(due.frames.length, 1);
    assert.match(due.frames[0].icon, /^data:image\/gif;base64,/);

    const chimeOff = buildIndicatorPayload({ test: "false", chime: "off" }, dueNow);
    assert.equal(chimeOff.sound, undefined);
    assert.equal(chimeOff.frames[0].text, "DRINK 08:00");

    const waiting = buildIndicatorPayload({ test: "false", chime: "true" }, waitingNow);
    assert.equal(waiting.sound, undefined);
    assert.equal(waiting.frames[0].text, "DRINK 08:00");
  });

  it("accepts boolean chime aliases", () => {
    for (const value of ["true", "1", "on"]) {
      assert.equal(parseSettings({ chime: value }).chime, true);
    }
    for (const value of ["false", "0", "off"]) {
      assert.equal(parseSettings({ chime: value }).chime, false);
    }
  });

  it("forces the reminder due state with test=true", () => {
    const payload = buildIndicatorPayload({ test: "true", chime: "1" }, new Date("2026-01-15T23:15:00Z"));
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.equal(payload.sound, undefined);
    const silent = buildIndicatorPayload({ test: "1", chime: "false" }, new Date("2026-01-15T23:15:00Z"));
    assert.equal(silent.sound, undefined);
    assert.equal(silent.frames[0].text, "DRINK WATER");
  });

  it("defaults to the due reminder when the query has no options", () => {
    const quietHours = new Date("2026-01-15T23:15:00Z");
    assert.equal(parseSettings({}).test, true);
    const payload = buildIndicatorPayload({}, quietHours);
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.equal(payload.sound, undefined);
    assert.ok(payload.frames.length >= 3);
  });

  it("honours test=false and custom hours instead of the zero-option default", () => {
    const quietHours = new Date("2026-01-15T23:15:00Z");
    assert.equal(parseSettings({ test: "false" }).test, false);
    const scheduled = buildIndicatorPayload({ test: "false" }, quietHours);
    assert.equal(scheduled.frames[0].text, "OFF HOURS");
    assert.deepEqual(Object.keys(scheduled), ["frames"]);

    assert.equal(parseSettings({ start_time: "09:00", end_time: "18:00" }).test, false);
    const customHours = buildIndicatorPayload({ start_time: "09:00", end_time: "18:00" }, quietHours);
    assert.equal(customHours.frames[0].text, "OFF HOURS");
  });

  it("sanitizes and uppercases the reminder message", () => {
    const payload = buildIndicatorPayload({ test: "true", message: "  sip some water!  " }, dueNow);
    assert.equal(payload.frames[0].text, "SIP SOME WATER!");
  });

  it("uses an icon override when provided", () => {
    const payload = buildIndicatorPayload({ test: "true", icon: "a439" }, dueNow);
    assert.equal(payload.frames[0].icon, "a439");
  });

  it("ignores unsubstituted LaMetric URL placeholders", () => {
    const quietHours = new Date("2026-01-15T23:15:00Z");
    const placeholderQuery = {
      chime: "${chime}",
      sound: "${sound}",
      interval: "${interval}",
      start_time: "${start_time}",
      end_time: "${end_time}",
      days: "${days}",
      tz: "${tz}",
      message: "${message}",
    };
    assert.deepEqual(normalizeQuery(placeholderQuery), {});
    assert.equal(parseSettings(placeholderQuery).test, true);
    const payload = buildIndicatorPayload(placeholderQuery, quietHours);
    assert.equal(payload.frames[0].text, "DRINK WATER");
    assert.equal(payload.sound, undefined);
  });
});

describe("schedule mode and Notify-friendly idle text", () => {
  const dueNow = new Date("2026-01-15T08:02:00Z");
  const idleA = new Date("2026-01-15T08:30:00Z");
  const idleB = new Date("2026-01-15T08:31:00Z");
  const nextSlot = new Date("2026-01-15T09:00:00Z");
  const quietA = new Date("2026-01-15T23:15:00Z");
  const quietB = new Date("2026-01-15T23:16:00Z");

  it("keeps bare /api/lametric in test mode", () => {
    assert.equal(parseSettings({}).test, true);
    assert.equal(buildIndicatorPayload({}, quietA).frames[0].text, "DRINK WATER");
  });

  it("holds the current reminder slot by default in mode=schedule", () => {
    assert.equal(parseSettings({ mode: "schedule" }).test, false);
    assert.equal(parseSettings({ mode: "schedule" }).idle, "hold");
    const due = buildIndicatorPayload({ mode: "schedule" }, dueNow);
    assert.equal(due.frames.length, 1);
    assert.equal(due.frames[0].text, "DRINK 08:00");
    const later = buildIndicatorPayload({ mode: "schedule" }, idleA);
    assert.equal(later.frames[0].text, "DRINK 08:00");
    const quiet = buildIndicatorPayload({ mode: "schedule" }, quietA);
    assert.equal(quiet.frames[0].text, "OFF HOURS");
  });

  it("keeps hold-slot text identical across consecutive minutes in the same slot", () => {
    const first = buildIndicatorPayload({ mode: "schedule" }, idleA);
    const second = buildIndicatorPayload({ mode: "schedule" }, idleB);
    assert.equal(first.frames[0].text, "DRINK 08:00");
    assert.equal(second.frames[0].text, "DRINK 08:00");
    assert.deepEqual(first.frames.map((frame) => frame.text), second.frames.map((frame) => frame.text));
  });

  it("changes hold-slot text once when the next reminder slot arrives", () => {
    const current = buildIndicatorPayload({ mode: "schedule" }, idleA);
    const next = buildIndicatorPayload({ mode: "schedule" }, nextSlot);
    assert.equal(current.frames[0].text, "DRINK 08:00");
    assert.equal(next.frames[0].text, "DRINK 09:00");
    assert.notEqual(current.frames[0].text, next.frames[0].text);
  });

  it("keeps off-hours text static across consecutive minutes", () => {
    const first = buildIndicatorPayload({ mode: "schedule" }, quietA);
    const second = buildIndicatorPayload({ mode: "schedule" }, quietB);
    assert.equal(first.frames.length, 1);
    assert.equal(first.frames[0].text, "OFF HOURS");
    assert.equal(second.frames[0].text, "OFF HOURS");
  });

  it("supports optional idle=static flipping between HYDRATED and DRINK WATER", () => {
    const idle = buildIndicatorPayload({ mode: "schedule", idle: "static" }, idleA);
    const due = buildIndicatorPayload({ mode: "schedule", idle: "static" }, dueNow);
    assert.equal(idle.frames[0].text, "HYDRATED");
    assert.equal(due.frames[0].text, "DRINK WATER");
  });

  it("supports optional idle=countdown without changing the due reminder", () => {
    const first = buildIndicatorPayload({ mode: "schedule", idle: "countdown" }, idleA);
    const second = buildIndicatorPayload({ mode: "schedule", idle: "countdown" }, idleB);
    assert.match(first.frames[0].text, /^NEXT \d+M$/);
    assert.match(second.frames[0].text, /^NEXT \d+M$/);
    assert.notEqual(first.frames[0].text, second.frames[0].text);

    const quiet = buildIndicatorPayload({ mode: "schedule", idle: "countdown" }, quietA);
    assert.equal(quiet.frames[0].text, "OFF");
    assert.equal(quiet.frames[1].text, "FRI 08:00");

    const due = buildIndicatorPayload({ mode: "schedule", idle: "countdown" }, dueNow);
    assert.equal(due.frames[0].text, "DRINK WATER");
  });
});
