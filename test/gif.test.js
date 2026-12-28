import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodeGif8x8, parseGifHeader } from "../src/gif8x8.js";
import {
  WATER_DROP_GIF,
  WATER_EMPTY_GIF,
  WATER_FILL_GIF,
  WATER_GOAL_GIF,
  WATER_HIGH_GIF,
  WATER_LOW_GIF,
  WATER_MID_GIF,
  WATER_QUIET_GIF,
} from "../src/icons.js";
import { FILL_PALETTE, waterFillFrames } from "../src/icon-art.js";

function decodeDataUri(uri) {
  assert.match(uri, /^data:image\/gif;base64,[A-Za-z0-9+/=]+$/);
  return Buffer.from(uri.split(",")[1], "base64");
}

describe("8x8 GIF encoder and icons", () => {
  it("encodes a valid GIF89a 8x8 image", () => {
    const gif = encodeGif8x8({
      palette: FILL_PALETTE,
      frames: waterFillFrames(),
      delayCs: 10,
    });
    const header = parseGifHeader(gif);
    assert.equal(header.header, "GIF89a");
    assert.equal(header.width, 8);
    assert.equal(header.height, 8);
    assert.equal(header.trailer, 0x3b);
    assert.ok(gif.length > 32);
  });

  it("exports data URIs for reminder and progress icons", () => {
    for (const uri of [WATER_FILL_GIF, WATER_DROP_GIF, WATER_QUIET_GIF, WATER_EMPTY_GIF, WATER_LOW_GIF, WATER_MID_GIF, WATER_HIGH_GIF, WATER_GOAL_GIF]) {
      const bytes = decodeDataUri(uri);
      const header = parseGifHeader(bytes);
      assert.equal(header.header, "GIF89a");
      assert.equal(header.width, 8);
      assert.equal(header.height, 8);
      assert.equal(header.trailer, 0x3b);
    }
  });

  it("writes matching GIF files into assets/", async () => {
    const files = [
      ["assets/water-fill.gif", WATER_FILL_GIF],
      ["assets/water-drop.gif", WATER_DROP_GIF],
      ["assets/water-quiet.gif", WATER_QUIET_GIF],
      ["assets/water-empty.gif", WATER_EMPTY_GIF],
      ["assets/water-low.gif", WATER_LOW_GIF],
      ["assets/water-mid.gif", WATER_MID_GIF],
      ["assets/water-high.gif", WATER_HIGH_GIF],
      ["assets/water-goal.gif", WATER_GOAL_GIF],
    ];
    for (const [path, uri] of files) {
      const file = await readFile(new URL(`../${path}`, import.meta.url));
      const header = parseGifHeader(file);
      assert.equal(header.header, "GIF89a");
      assert.equal(header.width, 8);
      assert.equal(header.height, 8);
      assert.equal(file.toString("base64"), uri.split(",")[1]);
    }
  });
});
