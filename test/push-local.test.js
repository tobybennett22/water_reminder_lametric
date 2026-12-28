import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildNotificationBody } from "../src/push-local.js";

describe("local notification payload", () => {
  it("keeps sound on the Local Notification API body", () => {
    const body = buildNotificationBody({ test: "true", chime: "true", sound: "water2" });
    assert.equal(body.priority, "warning");
    assert.ok(Array.isArray(body.model.frames));
    assert.equal(body.model.frames[0].text, "DRINK WATER");
    assert.equal(body.model.sound.category, "notifications");
    assert.equal(body.model.sound.id, "water2");
    assert.equal(body.model.sound.repeat, 1);
  });

  it("omits sound when chime is off", () => {
    const body = buildNotificationBody({ test: "true", chime: "false" });
    assert.equal(body.model.sound, undefined);
    assert.equal(body.model.frames[0].text, "DRINK WATER");
  });
});
