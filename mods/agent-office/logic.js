// Pure rules for the office: no herdr / gpui-kit imports, so `node --test` can run them.

export const SLEEP_AFTER_MS = 180000;

// from mathieucroset/herdr-pokemon-agents (MIT)
function find(node, id) {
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

export function nextIdleSince(prevStatus, status, prevSince, now) {
  if (status !== "idle") return undefined;
  if (prevStatus === undefined) return null;
  return prevStatus === "idle" ? prevSince : now;
}

export function moodOf({ status, failed, idleSince, now }) {
  if (failed && status !== "working") return "failed";
  if (status === "blocked") return "blocked";
  if (status === "working") return "working";
  if (status === "done") return "done";
  return idleSince == null || now - idleSince >= SLEEP_AFTER_MS ? "sleep" : "done";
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

export const scaleFor = (walkFh) => (walkFh > 64 ? 1 : 2);

const SHEET_ROW = { right: 2, left: 6, sleep: 0 };
export const sheetRow = (rows, dir) => Math.min(SHEET_ROW[dir], rows - 1);

export const frameCount = (anim, sheetW) =>
  Math.max(1, Math.min(anim.durations.length || 1, Math.floor(sheetW / anim.fw)));

export const cropOffset = (fw, fh, col, row, scale) => ({ left: -col * fw * scale, top: -row * fh * scale });

const parseLine = (line) => {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
};

// Last user/assistant main-thread record decides: API error, refusal, or user interrupt.
export function failedFromTail(text) {
  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const rec = parseLine(lines[i]);
    if (!rec || rec.isSidechain === true || (rec.type !== "user" && rec.type !== "assistant")) continue;
    if (rec.type === "assistant") return rec.isApiErrorMessage === true || rec.message?.stop_reason === "refusal";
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

const intersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function overlappingIds(rects) {
  const out = new Set();
  rects.forEach((a, i) => {
    for (const b of rects.slice(i + 1)) if (intersects(a, b)) out.add(a.id).add(b.id);
  });
  return out;
}

export function pickBubbles(items) {
  const picked = [];
  for (const it of [...items].sort((a, b) => b.seq - a.seq)) if (!picked.some((p) => intersects(p, it))) picked.push(it);
  return new Set(picked.map((p) => p.id));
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

// Where the feet of a w×h box may stand. A room too small for it gives a single point, never an inverted range.
export function floorFor(roomW, roomH, w, h, { pad, wall, label }) {
  const x0 = pad + w / 2;
  const y0 = Math.max(wall + pad, pad + h);
  return { x0, y0, x1: Math.max(x0, roomW - pad - w / 2), y1: Math.max(y0, roomH - pad - label) };
}

// The mod runtime can't measure text: estimate (CJK/Hangul wide), cap at the room, keep the box inside it.
const WIDE = /[ᄀ-ᇿ⺀-꓏가-힯豈-﫿＀-￯]/u;
export function bubbleBox(text, x, roomW, pad = 8) {
  const textW = [...text].reduce((s, c) => s + (WIDE.test(c) ? 11 : 6.5), 0);
  const w = Math.min(roomW - 2 * pad, Math.ceil(textW) + 12);
  return { x: Math.min(roomW - pad - w, Math.max(pad, Math.round(x - w / 2))), w };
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
