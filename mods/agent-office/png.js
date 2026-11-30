// Bounding box of the visible (alpha > 0) pixels inside one rectangle of a PNG, or null if it can't be read.
// Only 8-bit, non-interlaced PNGs (what SpriteCollab ships); anything else returns null and callers fall back.
import { inflateSync } from "zlib";

const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export function opaqueBox(bytes, rect) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let w, h, type, ok = false, trns = null;
  const idat = [];
  for (let i = 8; i + 8 <= bytes.length; ) {
    const n = dv.getUint32(i);
    const kind = String.fromCharCode(...bytes.subarray(i + 4, i + 8));
    const body = bytes.subarray(i + 8, i + 8 + n);
    if (kind === "IHDR") {
      w = dv.getUint32(i + 8);
      h = dv.getUint32(i + 12);
      type = body[9];
      ok = body[8] === 8 && body[12] === 0 && type in CHANNELS;
    } else if (kind === "tRNS") trns = body;
    else if (kind === "IDAT") idat.push(body);
    i += 12 + n;
  }
  if (!ok || !idat.length) return null;

  const bpp = CHANNELS[type];
  const stride = w * bpp;
  const raw = inflateSync(Uint8Array.from(idat.flatMap((c) => [...c])));
  if (raw.length < (stride + 1) * h) return null;
  const px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      px[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + [0, a, b, (a + b) >> 1, paeth][f]) & 255;
    }
  }
  const alpha = (x, y) =>
    type === 6 ? px[y * stride + x * 4 + 3] : type === 4 ? px[y * stride + x * 2 + 1] : type === 3 ? (trns?.[px[y * stride + x]] ?? 255) : 255;

  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < rect.h; y++)
    for (let x = 0; x < rect.w; x++)
      if (alpha(rect.x + x, rect.y + y) > 0) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
