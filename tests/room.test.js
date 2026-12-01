import test from "node:test";
import assert from "node:assert/strict";
import { slotRoomRects } from "../mods/agent-office/room.js";

test("slot room: wall band and floor tiles inside the room, at most 30 rects", () => {
  const rects = slotRoomRects(104, 62);
  assert.ok(rects.length <= 30, `${rects.length} rects`);
  for (const r of rects) assert.ok(r.x >= 0 && r.x + r.w <= 104 && r.y >= 0 && r.y + r.h <= 62 && r.w > 0 && r.h > 0, JSON.stringify(r));
});
