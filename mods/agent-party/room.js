// A party slot's room background: size in, flat list of rectangles out (pure, no herdr import, tested with node --test).
// Indoor pixel-art look seen from above; original palette. Drawn behind the characters.

const STRIPE = 16;

// Warm mid tones: light enough to read as a room, muted enough to sit in a dark app.
const C = {
  wall: "#a38a6c",
  stripe: "#927a5d",
  base: "#5c4837",
  floorA: "#b4a081",
  floorB: "#a59071",
};

// A party slot's tiny room: the same wall and checkered floor, no furniture (≤30 rects at 104×62).
export function slotRoomRects(W, H, wallH = 14, tile = 12) {
  const out = [{ x: 0, y: 0, w: W, h: wallH, c: C.wall }];
  for (let x = STRIPE / 2; x < W; x += STRIPE) out.push({ x, y: 0, w: STRIPE / 2, h: wallH - 2, c: C.stripe });
  out.push({ x: 0, y: wallH - 2, w: W, h: 2, c: C.base });
  out.push({ x: 0, y: wallH, w: W, h: H - wallH, c: C.floorA });
  for (let y = wallH, row = 0; y < H; y += tile, row++)
    for (let x = (row % 2) * tile; x < W; x += 2 * tile) out.push({ x, y, w: Math.min(tile, W - x), h: Math.min(tile, H - y), c: C.floorB });
  return out;
}
