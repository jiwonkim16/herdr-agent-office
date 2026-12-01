// Pure rules for the office: no herdr / gpui-kit imports, so `node --test` can run them.

export const SLEEP_AFTER_MS = 1800000;

// from mathieucroset/herdr-pokemon-agents (MIT)
export function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Sidebar narrower than 160px is the rail; the Office block lives inside it.
export function officeShown(layoutTree) {
  const sidebar = find(layoutTree, "sidebar");
  if (sidebar?.hidden || (sidebar?.size?.px ?? Infinity) < 160) return false;
  return !find(layoutTree, "office")?.hidden;
}

export const isOfficeAgent = (agent) => agent.app === "claude-code" || agent.app === "codex";

// First seen idle counts from now, so it still falls asleep SLEEP_AFTER_MS later.
export function nextIdleSince(prevStatus, status, prevSince, now) {
  if (status !== "idle") return undefined;
  return prevStatus === "idle" ? prevSince : now;
}

export function moodOf({ status, failed, idleSince, now }) {
  if (failed && status !== "working") return "failed";
  if (status === "blocked") return "blocked";
  if (status === "working") return "working";
  if (status === "done") return "done";
  // idle = answered and seen: usually waiting for the next instruction.
  return idleSince != null && now - idleSince >= SLEEP_AFTER_MS ? "sleep" : "waiting";
}

export const shouldRunFrames = (moods, visible) => visible === true && moods.includes("working");

// Status glyph / spinner / separator before a title, plus Codex's "[ ! ] " / "[ . ] " mark.
// Stops at an opening bracket, quote or emoji. `keep` lists extra characters not to strip.
// from mathieucroset/herdr-pokemon-agents (MIT)
const leadRe = (keep) =>
  new RegExp(
    String.raw`^(?:\[ [!.] \] |[✋⏳]️?(?=\s)|(?!(?:\p{Emoji}️|[#*]⃣))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}${keep}])+`,
    "u",
  );
const LEAD = leadRe("");
const LEAD_KEEP_PATH = leadRe("~/");

export const cleanTitle = (title) => (title ?? "").replace(LEAD, "").trim();

export function bubbleText({ title, address, program }) {
  const live = cleanTitle(title);
  // cleanTitle would strip a path's leading ~ or /, so test the title with only its glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((title ?? "").replace(LEAD_KEEP_PATH, ""));
  const telling = live && live !== address && live !== program?.name && !path && !live.includes("@") && live.toLowerCase() !== program?.key;
  return telling ? live : null;
}

export const labelOf = (agent, tab) =>
  agent.pane_name || (tab?.named ? tab.name : "") || agent.space_name || agent.address;

export const padDex = (id) => String(id).padStart(4, "0");

// from mathieucroset/herdr-pokemon-agents (MIT) parseAnims, regex-based (no XML parser in the mod runtime)
export function parseAnimData(xml) {
  const anims = {};
  const tag = (s, t) => s.match(new RegExp(`<${t}>\\s*([^<]*?)\\s*</${t}>`))?.[1];
  for (const [, body] of String(xml ?? "").matchAll(/<Anim>([\s\S]*?)<\/Anim>/g)) {
    const name = tag(body, "Name");
    if (!name) continue;
    anims[name] = {
      name,
      copyOf: tag(body, "CopyOf") || null,
      fw: Number(tag(body, "FrameWidth")) || 0,
      fh: Number(tag(body, "FrameHeight")) || 0,
      durations: [...body.matchAll(/<Duration>\s*(\d+)\s*<\/Duration>/g)].map((m) => Number(m[1])),
    };
  }
  return anims;
}

const MAX_COPY_HOPS = 4;
export function resolveAnim(anims, name) {
  let anim = anims[name];
  for (let hops = 0; anim?.copyOf && hops < MAX_COPY_HOPS; hops++) anim = anims[anim.copyOf];
  return anim && !anim.copyOf && anim.fw > 0 && anim.fh > 0 ? anim : null;
}

export function parseSipsSize(stdout) {
  const w = Number(/pixelWidth:\s*(\d+)/.exec(stdout)?.[1]);
  const h = Number(/pixelHeight:\s*(\d+)/.exec(stdout)?.[1]);
  return w > 0 && h > 0 ? { w, h } : null;
}

export const scaleFor = (walkFh) => (walkFh > 64 ? 0.5 : 1);

const SHEET_ROW = { down: 0, right: 2, left: 6, sleep: 0 };
export const sheetRow = (rows, dir) => Math.min(SHEET_ROW[dir], rows - 1);

// A walker really changes position only between its start and arrival; `ch.walking` stays true after arriving.
export const isMoving = (mood, ch, now) => mood === "working" && ch.walking && now < ch.start + ch.dur;

// Everyone faces front (row 0) except asleep (sleep row) and a character actually moving (its side).
export const facingRow = (rows, mood, moving, dir) => sheetRow(rows, mood === "sleep" ? "sleep" : moving ? dir : "down");

export const frameCount = (anim, sheetW) =>
  Math.max(1, Math.min(anim.durations.length || 1, Math.floor(sheetW / anim.fw)));

// One frame (sheet, row, col) inside a size×size face cell. The idle body (box = its bounds in the idle frame, whole frame if unknown)
// is centered at `scale`, shrunk only if it would not fit the cell. Other sheets are bottom-aligned and centered on the idle frame, so frames don't jump.
export function faceLayout(idle, box, sheet, row, col, size, scale) {
  const b = box ?? { x: 0, y: 0, w: idle.fw, h: idle.fh };
  const k = Math.min(scale, size / Math.max(b.w, b.h));
  const ix = (size - b.w * k) / 2 - b.x * k;
  const iy = (size - b.h * k) / 2 - b.y * k;
  return {
    left: ix + ((idle.fw - sheet.fw) * k) / 2,
    top: iy + (idle.fh - sheet.fh) * k,
    w: sheet.fw * k,
    h: sheet.fh * k,
    imgLeft: -col * sheet.fw * k,
    imgTop: -row * sheet.fh * k,
    sheetW: sheet.w * k,
    sheetH: sheet.h * k,
  };
}

export const cropOffset = (fw, fh, col, row, scale) => ({ left: -col * fw * scale, top: -row * fh * scale });

const parseLine = (line) => {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
};

// Last user/assistant main-thread record decides: API error, refusal, max_tokens, or user interrupt.
export function failedFromTail(text) {
  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const rec = parseLine(lines[i]);
    if (!rec || rec.isSidechain === true || (rec.type !== "user" && rec.type !== "assistant")) continue;
    if (rec.type === "assistant") return rec.isApiErrorMessage === true || rec.message?.stop_reason === "refusal" || rec.message?.stop_reason === "max_tokens";
    const c = rec.message?.content;
    const texts = typeof c === "string" ? [c] : Array.isArray(c) ? c.filter((p) => p?.type === "text").map((p) => p.text) : [];
    return texts.some((t) => typeof t === "string" && t.startsWith("[Request interrupted"));
  }
  return false;
}

export const DEX_COUNT = 151;
export const PICKS_MAX = 300;

// FNV-1a 32-bit, unsigned. from mathieucroset/herdr-pokemon-agents (MIT)
export function hashString(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

// Pass 1 honours saved picks everywhere; pass 2 hashes the rest to a free number (duplicates only when all 151 are taken).
export function assignPokemon(list, saved) {
  const ids = {};
  const fresh = {};
  const used = new Set();
  const savedId = (a) => (a.pane ? saved[a.pane] : undefined);
  for (const a of list) {
    const n = savedId(a);
    if (Number.isInteger(n) && n >= 1 && n <= DEX_COUNT) {
      ids[a.address] = n;
      used.add(n);
    }
  }
  for (const a of list) {
    if (a.address in ids) continue;
    const start = (hashString(a.pane || a.address) % DEX_COUNT) + 1;
    let id = start;
    for (let i = 0; i < DEX_COUNT; i++) {
      const c = ((start - 1 + i) % DEX_COUNT) + 1;
      if (!used.has(c)) {
        id = c;
        used.add(c);
        if (a.pane) fresh[a.pane] = c;
        break;
      }
    }
    ids[a.address] = id;
  }
  return { ids, fresh };
}

// Oldest keys (insertion order) go first.
export function prunePicks(picks, max = PICKS_MAX) {
  const entries = Object.entries(picks);
  return Object.fromEntries(entries.slice(Math.max(0, entries.length - max)));
}

// A user's pick becomes the newest entry, so pruning drops it last.
export function pickPokemon(saved, pane, id, max = PICKS_MAX) {
  const { [pane]: _, ...rest } = saved;
  return prunePicks({ ...rest, [pane]: id }, max);
}

// A random number no other agent uses, never the current one; null when none is free.
export function rerollPokemon(current, used, rand) {
  const taken = new Set(used);
  const free = [];
  for (let n = 1; n <= DEX_COUNT; n++) if (n !== current && !taken.has(n)) free.push(n);
  return free.length ? free[Math.floor(rand() * free.length)] : null;
}

// Rows [first, last] on screen in a scroll area of equal rows, plus `margin` rows each side.
export function visibleRows(offsetY, viewH, rowH, rows, margin = 1) {
  const first = Math.max(0, Math.floor(offsetY / rowH) - margin);
  const last = Math.min(rows - 1, Math.floor((offsetY + Math.max(0, viewH - 1)) / rowH) + margin);
  return [first, last];
}

// New picker downloads: ids in rows first..last (the rows on screen now), top first, so that at most `cap` run at once.
// Rows scrolled past are never passed in, so a fast scroll starts nothing behind it.
export function downloadsToStart(first, last, cols, total, busy, cap, canStart) {
  const out = [];
  for (let n = first * cols + 1; n <= Math.min(total, (last + 1) * cols) && out.length < cap - busy; n++) if (canStart(n)) out.push(n);
  return out;
}

// The sprite to draw for an agent: the ready one, else the last one drawn for it (a new number still loading), else null.
export function holdSprite(held, address, ready) {
  if (ready) held[address] = ready;
  return held[address] ?? null;
}

export const clampToFloor = (p, f) => ({
  x: Math.min(f.x1, Math.max(f.x0, p.x)),
  y: Math.min(f.y1, Math.max(f.y0, p.y)),
});

export function randomTarget(cur, floor, rand) {
  const draw = () => clampToFloor({ x: floor.x0 + rand() * (floor.x1 - floor.x0), y: floor.y0 + rand() * (floor.y1 - floor.y0) }, floor);
  const first = draw();
  return Math.hypot(first.x - cur.x, first.y - cur.y) < 40 ? draw() : first;
}

export const walkDuration = (from, to, pxPerSec = 40) => Math.max(1, (Math.hypot(to.x - from.x, to.y - from.y) / pxPerSec) * 1000);

export function positionAt(m, now) {
  const t = Math.min(1, Math.max(0, (now - m.start) / m.dur));
  return { x: m.from.x + (m.to.x - m.from.x) * t, y: m.from.y + (m.to.y - m.from.y) * t };
}

export const facing = (fromX, toX, prev) => (toX > fromX ? "right" : toX < fromX ? "left" : prev);

// Sizes around a character, in px. The bubble sits above the sprite, the name tag under it,
// the status mark just outside the sprite's top-right corner (overlapping it by MARK.overlap).
export const TAG_W = 104;
export const TAG_H = 16;
export const BUBBLE_H = 18;
export const MIN_W = 40; // narrower cells hide the tag and the bubble
export const MARK = { w: 14, h: 12, overlap: 3 };
const ABOVE = BUBBLE_H + 2;
const RISE = MARK.h - MARK.overlap;
const OUT = MARK.w - MARK.overlap;

// How far a character reaches from its feet: left/right/up/down. A cell without the bubble still keeps room for the mark.
export const reach = (sprite, tagW, bubble) => ({
  l: Math.max(sprite.w / 2, tagW / 2),
  r: Math.max(sprite.w / 2 + OUT, tagW / 2),
  u: sprite.h + (bubble ? ABOVE : RISE),
  d: tagW ? TAG_H : 0,
});

// The floor split into rows×cols cells, one character each, so characters never overlap (walking included).
// Ranked by what every cell can show inside it: bubble + tag, then tag, then sprite + mark alone, then nothing fits;
// then the grid whose cells hold the full box most comfortably; fewer cells on a tie.
export function planCells(n, area, sprite) {
  const full = reach(sprite, TAG_W, true);
  const [boxW, boxH] = [full.l + full.r, full.u + full.d];
  let best = null;
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(Math.max(1, n) / cols);
    const [w, h] = [area.w / cols, area.h / rows];
    // Rounded cell edges leave every cell at least the floor of the even share.
    const cell = { w: Math.floor(w), h: Math.floor(h) };
    const tag = labelFor(cell, sprite);
    const bubble = bubbleFits(cell, sprite.h, tag);
    const r = reach(sprite, tag, bubble);
    const tier = r.l + r.r > cell.w || r.u + r.d > cell.h ? 0 : !tag ? 1 : bubble ? 3 : 2;
    const room = Math.min(w / boxW, h / boxH);
    if (!best || tier > best.tier || (tier === best.tier && room > best.room)) best = { cols, rows, tier, room };
  }
  const edge = (start, len, i, k) => Math.round(start + (len * i) / k);
  const cells = [];
  for (let r = 0; r < best.rows; r++)
    for (let c = 0; c < best.cols; c++) {
      const x = edge(area.x, area.w, c, best.cols);
      const y = edge(area.y, area.h, r, best.rows);
      cells.push({ x, y, w: edge(area.x, area.w, c + 1, best.cols) - x, h: edge(area.y, area.h, r + 1, best.rows) - y });
    }
  return cells;
}

// Each address keeps its cell while that cell exists; newcomers (and those whose cell went) take the lowest free one.
export function assignCells(addresses, prev, count) {
  const out = {};
  const taken = new Set();
  for (const a of addresses) {
    const i = prev[a];
    if (Number.isInteger(i) && i < count && !taken.has(i)) taken.add((out[a] = i));
  }
  let next = 0;
  for (const a of addresses) {
    if (a in out) continue;
    while (taken.has(next)) next++;
    taken.add((out[a] = next));
  }
  return out;
}

// Name tag width in a cell: the widest that fits beside the mark (the tag is centred on the feet, the mark sticks out
// right of the sprite), capped at TAG_W; 0 (hidden) when under MIN_W or the cell is too short for mark + sprite + tag.
export function labelFor(cell, sprite) {
  const w = Math.min(TAG_W, cell.w, 2 * cell.w - sprite.w - 2 * OUT);
  return w >= MIN_W && cell.h >= RISE + sprite.h + TAG_H ? w : 0;
}

// The tag wins the height: the bubble only gets a cell with room for it on top of sprite + shown tag.
export const bubbleFits = (cell, spriteH, tagW) => cell.w >= MIN_W && cell.h >= ABOVE + spriteH + (tagW ? TAG_H : 0);

// Where the feet may stand so the whole reach stays inside the cell. Too big: the cell's middle.
export function cellFloor(cell, { l, r, u, d }) {
  const span = (start, len, before, after) =>
    before + after >= len ? Array(2).fill(start + (len - before - after) / 2 + before) : [start + before, start + len - after];
  const [x0, x1] = span(cell.x, cell.w, l, r);
  const [y0, y1] = span(cell.y, cell.h, u, d);
  return { x0, x1, y0, y1 };
}

// The mod runtime can't measure text: estimate (CJK/Hangul wide), cap at the cell, keep the box inside it.
const WIDE = /[ᄀ-ᇿ⺀-꓏가-힯豈-﫿＀-￯]/u;
export function bubbleBox(text, x, cell, pad = 2) {
  const textW = [...text].reduce((s, c) => s + (WIDE.test(c) ? 11 : 6.5), 0);
  const w = Math.min(cell.w - 2 * pad, Math.ceil(textW) + 12);
  return { x: Math.min(cell.x + cell.w - pad - w, Math.max(cell.x + pad, Math.round(x - w / 2))), w };
}

// A failure found by a late check is dropped if the agent started a new turn meanwhile.
export const keepFailure = (failed, lastStatus, nowStatus) => failed && lastStatus !== "working" && nowStatus !== "working";

export const FAIL_RECHECK_MS = 20000;

// One Claude agent to check for a failed turn, or null.
// First seen > status changed (asleep too) > periodic (not asleep); within a tier, the one waiting longest.
export function nextFailCheck(list, last, moods, failed, now) {
  let best = null;
  for (const a of list) {
    if (a.app !== "claude-code" || a.status === "working" || failed.has(a.address)) continue;
    const l = last.get(a.address);
    const rank =
      !l ? [0, a.seq]
      : l.status !== a.status ? [1, a.seq]
      : now - l.at >= FAIL_RECHECK_MS && moods[a.address] !== "sleep" ? [2, l.at]
      : null;
    if (rank && (!best || rank[0] < best.rank[0] || (rank[0] === best.rank[0] && rank[1] < best.rank[1]))) best = { a, rank };
  }
  return best?.a ?? null;
}
