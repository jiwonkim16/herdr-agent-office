// The room's background: size in, flat list of rectangles out (pure, no herdr import, tested with node --test).
// Indoor pixel-art look seen from above; original layout and palette. Drawn behind the characters.

export const WALL_H = 34;
const TILE = 24;
const STRIPE = 16;

// Warm mid tones: light enough to read as a room, muted enough to sit in a dark app.
const C = {
  wall: "#a38a6c",
  stripe: "#927a5d",
  shade: "#7a634b",
  base: "#5c4837",
  floorA: "#b4a081",
  floorB: "#a59071",
  wood: "#7a5c42",
  woodDark: "#55402f",
  woodLight: "#9a7753",
  glass: "#93b6c2",
  glassHi: "#c2dbe0",
  face: "#eee5d1",
  hand: "#3d3127",
  books: ["#b0614d", "#5d8789", "#c49d4c", "#6a7ca3", "#86975a"],
  monitor: "#454a52",
  screen: "#79ae9e",
  keys: "#dcd3c1",
  chair: "#5d6c82",
  chairBack: "#46526a",
  pot: "#a35f40",
  potRim: "#86492f",
  leaf: "#5b8a4b",
  leafHi: "#73a45c",
  rug: "#8a4a40",
  rugIn: "#a2614d",
  rugLine: "#bd8a60",
  mat: "#5c6b50",
  matIn: "#6d7f5f",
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
