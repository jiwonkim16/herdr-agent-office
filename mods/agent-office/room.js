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

// [{x, y, w, h, c, r?}] for a roomW×roomH room. Later entries are drawn on top of earlier ones.
export function roomRects(W, H) {
  W = Math.round(W);
  H = Math.round(H);
  const out = [];
  const rect = (x, y, w, h, c, r) => out.push(r ? { x, y, w, h, c, r } : { x, y, w, h, c });

  // Wall: striped paper, a dark line under the ceiling, a skirting board.
  rect(0, 0, W, WALL_H, C.wall);
  for (let x = STRIPE / 2; x < W; x += STRIPE) rect(x, 0, STRIPE / 2, WALL_H - 3, C.stripe);
  rect(0, 0, W, 2, C.shade);
  rect(0, WALL_H - 3, W, 3, C.base);

  // Floor: checkered tiles (only the darker half is drawn over the base).
  rect(0, WALL_H, W, H - WALL_H, C.floorA);
  for (let y = WALL_H, row = 0; y < H; y += TILE, row++)
    for (let x = (row % 2) * TILE; x < W; x += 2 * TILE) rect(x, y, TILE, TILE, C.floorB);

  // Window, left of the wall.
  rect(14, 5, 44, 22, C.wood);
  rect(16, 7, 40, 18, C.glass);
  rect(19, 9, 10, 3, C.glassHi);
  rect(35, 7, 2, 18, C.wood);
  rect(16, 15, 40, 2, C.wood);
  rect(12, 27, 48, 3, C.woodLight);

  // Wall clock, middle.
  const cx = Math.round(W / 2);
  rect(cx - 8, 7, 16, 16, C.wood, 8);
  rect(cx - 6, 9, 12, 12, C.face, 6);
  rect(cx - 1, 11, 2, 5, C.hand);
  rect(cx - 1, 14, 5, 2, C.hand);

  // Bookshelf against the wall on the right, standing a little onto the floor.
  const bx = W - 58;
  rect(bx, 3, 42, 44, C.wood);
  rect(bx + 3, 6, 36, 38, C.woodDark);
  rect(bx + 3, 18, 36, 3, C.wood);
  rect(bx + 3, 32, 36, 3, C.wood);
  const heights = [10, 8, 11, 9, 7];
  for (const [row, bottom] of [18, 32, 44].entries())
    for (let i = 0; i < 5; i++) {
      const h = heights[(i + row * 2) % 5] - (row === 2 ? 1 : 0);
      rect(bx + 5 + i * 7, bottom - h, 6, h, C.books[(i + row) % 5]);
    }

  // PC desk under the window, chair in front of it.
  rect(8, WALL_H, 48, 18, C.woodLight);
  rect(8, WALL_H + 18, 48, 4, C.wood);
  rect(14, WALL_H - 10, 22, 14, C.monitor);
  rect(16, WALL_H - 8, 18, 9, C.screen);
  rect(23, WALL_H + 4, 4, 3, C.monitor);
  rect(14, WALL_H + 9, 22, 5, C.keys);
  rect(41, WALL_H + 9, 4, 5, C.keys);
  rect(49, WALL_H + 4, 6, 6, C.face, 2);
  rect(18, WALL_H + 20, 14, 11, C.chair, 3);
  rect(17, WALL_H + 29, 16, 4, C.chairBack, 2);

  // Runner rug along the left edge, below the chair (feet never get closer than 56px to the side).
  const ry = WALL_H + 44;
  const rh = Math.max(20, Math.min(70, H - ry - 14));
  rect(6, ry, 44, rh, C.rug, 2);
  rect(9, ry + 3, 38, rh - 6, C.rugIn);
  rect(12, ry + 6, 32, rh - 12, C.rugLine);
  rect(14, ry + 8, 28, rh - 16, C.rugIn);

  // Door mat at the bottom edge.
  rect(cx - 18, H - 10, 36, 10, C.mat);
  rect(cx - 15, H - 7, 30, 7, C.matIn);

  // Potted plant, bottom-right corner.
  rect(W - 28, H - 34, 20, 16, C.leaf, 8);
  rect(W - 24, H - 39, 12, 10, C.leafHi, 5);
  rect(W - 24, H - 20, 12, 14, C.pot);
  rect(W - 26, H - 21, 16, 3, C.potRim);

  return out;
}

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
