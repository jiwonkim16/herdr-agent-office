import test from "node:test";
import assert from "node:assert/strict";
import { roomRects, slotRoomRects } from "../mods/agent-office/room.js";

test("room background stays within the element budget and starts inside the room", () => {
  for (const [w, h] of [[160, 189], [268, 189], [295, 189], [420, 189]]) {
    const rects = roomRects(w, h);
    assert.ok(rects.length <= 150, `${w}x${h}: ${rects.length} rects`);
    for (const r of rects) {
      assert.ok(r.x >= 0 && r.x < w && r.y >= 0 && r.y < h && r.w > 0 && r.h > 0, `${w}x${h}: ${JSON.stringify(r)}`);
      assert.match(r.c, /^#[0-9a-f]{6}$/);
    }
  }
});

test("slot room: wall band and floor tiles inside the room, at most 30 rects", () => {
  const rects = slotRoomRects(104, 62);
  assert.ok(rects.length <= 30, `${rects.length} rects`);
  for (const r of rects) assert.ok(r.x >= 0 && r.x + r.w <= 104 && r.y >= 0 && r.y + r.h <= 62 && r.w > 0 && r.h > 0, JSON.stringify(r));
});
