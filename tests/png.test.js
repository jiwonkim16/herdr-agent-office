import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { opaqueBox } from "../mods/agent-office/png.js";

// 8×4 RGBA PNG, filter 0, one opaque pixel run at x 2..4, y 1..2 (CRCs are not checked).
function png(w, h, on) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) raw[y * (w * 4 + 1) + 1 + x * 4 + 3] = 255;
  const chunk = (k, d) => Buffer.concat([Buffer.from([d.length >>> 24, d.length >>> 16, d.length >>> 8, d.length].map((v) => v & 255)), Buffer.from(k), d, Buffer.alloc(4)]);
  const ihdr = Buffer.from([0, 0, 0, w, 0, 0, 0, h, 8, 6, 0, 0, 0]);
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

test("opaqueBox: bounds of visible pixels inside the rect", () => {
  const p = png(8, 4, (x, y) => x >= 2 && x <= 4 && y >= 1 && y <= 2);
  assert.deepEqual(opaqueBox(p, { x: 0, y: 0, w: 8, h: 4 }), { x: 2, y: 1, w: 3, h: 2 });
  assert.deepEqual(opaqueBox(p, { x: 1, y: 1, w: 4, h: 3 }), { x: 1, y: 0, w: 3, h: 2 });
  assert.equal(opaqueBox(p, { x: 5, y: 0, w: 3, h: 4 }), null);
});
