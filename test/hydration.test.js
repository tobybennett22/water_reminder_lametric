import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addDelta,
  applySync,
  computeStreak,
  emptyState,
  evaluateNudge,
  evaluateSmartSkip,
  logGlass,
  parseSyncPayload,
  progressLevel,
  resetToday,
  resolveProgressIcon,
  setDailyTotal,
  setSnooze,
  todayKey,
  undoLast,
} from "../src/hydration.js";
import { parseSettings } from "../src/reminder.js";
import { LAMETRIC_ICON_IDS } from "../src/icons.js";

const londonMorning = new Date("2026-01-15T08:30:00Z");
const settings = parseSettings({ mode: "schedule", tz: "Europe/London" });

describe("button logging", () => {
  it("logs a default 250 ml glass and supports undo/reset", () => {
    let state = emptyState();
    state = logGlass(state, { tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 250);
    state = logGlass(state, { ml: 300, tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 550);
    state = undoLast(state, { tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 250);
    state = resetToday(state, { tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 0);
  });
});

describe("intake sync payloads", () => {
  it("accepts a daily total in ml", () => {
    const parsed = parseSyncPayload({ total_ml: 1500 });
    assert.equal(parsed.kind, "total");
    const state = applySync(emptyState(), parsed, { tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 1500);
  });

  it("accepts an incremental delta and liter values", () => {
    let state = applySync(emptyState(), parseSyncPayload({ delta_ml: 250 }), { tz: "Europe/London", now: londonMorning });
    state = applySync(state, parseSyncPayload({ liters: 0.5 }), { tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 750);
  });

  it("parses Health Connect Webhook hydration records in liters", () => {
    const payload = {
      timestamp: "2026-01-15T09:00:00Z",
      app_version: "1.9.0",
      timezone: "UTC",
      hydration: [
        {
          liters: 0.25,
          start_time: "2026-01-15T08:10:00Z",
          end_time: "2026-01-15T08:10:00Z",
          metadata: { id: "hc-1" },
        },
        {
          liters: 0.3,
          start_time: "2026-01-15T08:40:00Z",
          end_time: "2026-01-15T08:40:00Z",
          metadata: { id: "hc-2" },
        },
      ],
    };
    const parsed = parseSyncPayload(payload);
    assert.equal(parsed.kind, "hydration_delta");
    let state = applySync(emptyState(), parsed, { tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 550);
    state = applySync(state, parsed, { tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 550);
  });

  it("accepts older millilitre Health Connect webhook shapes", () => {
    const parsed = parseSyncPayload({
      hydration: [{ ml: 240, time: "2026-01-15T08:15:00Z" }],
    });
    const state = applySync(emptyState(), parsed, { tz: "Europe/London", now: londonMorning });
    assert.equal(state.days["2026-01-15"].total_ml, 240);
  });
});

describe("smart skip, snooze, and nudges", () => {
  it("skips when intake is on or ahead of expected pace", () => {
    let state = setDailyTotal(emptyState(), 1200, { tz: "Europe/London", now: new Date("2026-01-15T12:00:00Z") });
    const skip = evaluateSmartSkip(state, settings, new Date("2026-01-15T12:00:00Z"), { smart_skip: "1" });
    assert.equal(skip.skip, true);
    assert.ok(["on_track", "recent_drink", "goal_met"].includes(skip.reason));
  });

  it("does not skip when behind pace and no recent drink", () => {
    const state = setDailyTotal(emptyState(), 100, { tz: "Europe/London", now: new Date("2026-01-15T12:00:00Z") });
    state.days["2026-01-15"].last_drink_at = "2026-01-15T08:00:00Z";
    const skip = evaluateSmartSkip(state, settings, new Date("2026-01-15T12:00:00Z"), { smart_skip: "1", recent_minutes: "30" });
    assert.equal(skip.skip, false);
    assert.equal(skip.reason, "behind");
  });

  it("respects snooze and repeat nudge timing", () => {
    let state = emptyState({ tracking_active: true, goal_ml: 2000 });
    const dueAt = new Date("2026-01-15T10:00:00Z");
    let nudge = evaluateNudge(state, { smart_skip: "0", interval: "60" }, dueAt);
    assert.equal(nudge.due, true);
    state = setSnooze(state, 30, dueAt);
    nudge = evaluateNudge(state, { smart_skip: "0" }, new Date("2026-01-15T10:10:00Z"));
    assert.equal(nudge.due, false);
    assert.equal(nudge.reason, "snoozed");
    state.snooze_until = "2026-01-15T10:00:00Z";
    state.last_nudge_at = "2026-01-15T10:00:00Z";
    state.last_nudge_slot = nudge.slot;
    const waiting = evaluateNudge(state, { smart_skip: "0", repeat: "15" }, new Date("2026-01-15T10:05:00Z"));
    assert.equal(waiting.due, false);
    const repeat = evaluateNudge(state, { smart_skip: "0", repeat: "15" }, new Date("2026-01-15T10:16:00Z"));
    assert.equal(repeat.due, true);
    assert.equal(repeat.reason, "repeat");
    state = logGlass(state, { tz: "Europe/London", now: new Date("2026-01-15T10:17:00Z") });
    const afterDrink = evaluateNudge(state, { smart_skip: "0" }, new Date("2026-01-15T10:18:00Z"));
    assert.equal(afterDrink.due, false);
  });
});

describe("streaks, timezones, and icons", () => {
  it("counts consecutive goal days and uses the requested timezone", () => {
    const state = emptyState({
      goal_ml: 2000,
      days: {
        "2026-01-13": { total_ml: 2000 },
        "2026-01-14": { total_ml: 2100 },
        "2026-01-15": { total_ml: 500 },
      },
    });
    const streak = computeStreak(state, { tz: "Europe/London", goalMl: 2000, now: londonMorning });
    assert.equal(streak.today_met, false);
    assert.equal(streak.streak, 2);

    const utcEvening = new Date("2026-01-15T23:30:00Z");
    assert.equal(todayKey("Europe/London", utcEvening), "2026-01-15");
    assert.equal(todayKey("Pacific/Auckland", utcEvening), "2026-01-16");
  });

  it("includes today once the goal is met", () => {
    const state = emptyState({
      goal_ml: 2000,
      days: {
        "2026-01-14": { total_ml: 2000 },
        "2026-01-15": { total_ml: 2000 },
      },
    });
    const streak = computeStreak(state, { tz: "Europe/London", now: londonMorning });
    assert.equal(streak.streak, 2);
    assert.equal(streak.today_met, true);
  });

  it("chooses progress icons and honours overrides", () => {
    assert.equal(progressLevel(0, 2000), "empty");
    assert.equal(progressLevel(200, 2000), "low");
    assert.equal(progressLevel(600, 2000), "mid");
    assert.equal(progressLevel(1200, 2000), "high");
    assert.equal(progressLevel(2000, 2000), "goal");
    assert.equal(resolveProgressIcon({ totalMl: 0, goalMl: 2000, iconStyle: "id" }), LAMETRIC_ICON_IDS.empty);
    assert.equal(resolveProgressIcon({ totalMl: 2000, goalMl: 2000, iconStyle: "id" }), LAMETRIC_ICON_IDS.goal);
    assert.equal(resolveProgressIcon({ totalMl: 100, goalMl: 2000, due: true, iconStyle: "id" }), LAMETRIC_ICON_IDS.drop);
    assert.equal(resolveProgressIcon({ totalMl: 100, goalMl: 2000, override: "a439" }), "a439");
  });
});
