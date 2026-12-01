import { isOfficeAgent, cleanTitle, hashString, moodOf } from "./logic.js";
import { FIRST_TYPE } from "./types.js";

// The picker popup's geometry (picker.js draws it, party.js opens it at this size): six cells without sideways scrolling, five rows tall.
export const PICK = { cols: 6, cell: 40, gap: 4, pad: 8, bar: 10, head: 34, visible: 5 };
export const PICKER_W = PICK.pad * 2 + PICK.cols * PICK.cell + (PICK.cols - 1) * PICK.gap + PICK.bar;
export const PICKER_H = PICK.head + PICK.visible * (PICK.cell + PICK.gap);

// Rows in agents() order; live children (and deeper) sit right under their top ancestor at depth 1.
export function partyRows(agents, terminals) {
  const parentOf = new Map(terminals.filter((t) => t.state === "live" && t.parent).map((t) => [t.address, t.parent]));
  const listed = new Set(agents.map((a) => a.address));
  // Top listed ancestor, or null when there is none or the chain loops back to the agent itself.
  const rootOf = (address) => {
    let top = null;
    const seen = new Set();
    for (let cur = parentOf.get(address); cur && !seen.has(cur); cur = parentOf.get(cur)) {
      if (cur === address) return null;
      if (listed.has(cur)) top = cur;
      seen.add(cur);
    }
    return top;
  };
  const roots = [];
  const kids = new Map();
  for (const a of agents) {
    const top = rootOf(a.address);
    if (top === null) roots.push(a);
    else kids.set(top, [...(kids.get(top) ?? []), a]);
  }
  const row = (a, depth) => ({ address: a.address, depth, pokemon: isOfficeAgent(a) });
  return roots.flatMap((a) => [row(a, 0), ...(kids.get(a.address) ?? []).map((k) => row(k, 1))]);
}

export const speakerOf = (agents) =>
  agents.find((a) => a.focused === true)?.address ?? agents.reduce((m, a) => (m === null || (a.seq ?? -Infinity) > (m.seq ?? -Infinity) ? a : m), null)?.address ?? null;

// The speaker (space name) and what they say, kept apart so the box can draw the name on its own line.
export function dialogueParts(agent, mood) {
  const title = cleanTitle(agent.title);
  const tail = title ? ` — ${title}` : "";
  const text =
    mood === "blocked" ? `확인이 필요해요!${tail}`
    : mood === "failed" ? `문제가 생겼어요${tail}`
    : mood === "waiting" ? `다음 지시를 기다려요${tail}`
    : mood === "done" ? `다 했어요${tail}`
    : mood === "sleep" ? "zZ…"
    : title || "작업 중";
  return { speaker: agent.space_name || "", text };
}

export function dialogueLine(agent, mood) {
  const { speaker, text } = dialogueParts(agent, mood);
  return speaker ? `${speaker}: ${text}` : text;
}

// At most maxMs/minStepMs ticks; each tick reveals perStep characters.
export function typePlan(text, maxMs = 1000, minStepMs = 30) {
  const len = [...text].length;
  const steps = Math.min(len, Math.floor(maxMs / minStepMs));
  if (steps === 0) return { steps: 0, stepMs: 0, perStep: 0 };
  return { steps, stepMs: Math.max(minStepMs, Math.floor(maxMs / steps)), perStep: Math.ceil(len / steps) };
}

export const isRail = (width) => width < 120;

// Decoration only, shared by the party and menu: the mood's color, not a measured value. Working is purple (green reads as done).
export const moodColor = (t, mood) => ({ working: "#9d8cff", blocked: t.ansi3, failed: t.ansi1, waiting: t.ansi6, done: t.ansi2 })[mood] ?? t.ansi8;

// The glyph a mood shows beside an agent (Office and party), colored by moodColor; null for working.
const GLYPH = { blocked: "!", failed: "✗", done: "✓", waiting: "…", sleep: "zZ" };
export const markOf = (t, mood) => (GLYPH[mood] ? [GLYPH[mood], moodColor(t, mood)] : null);

// Most urgent first. Per space id: the mood of its most urgent agent; absent when it has none.
const URGENCY = ["blocked", "failed", "working", "waiting", "done", "sleep"];
export function spaceMarks(agents, moods = {}) {
  const marks = {};
  for (const a of agents) {
    const mood = moods[a.address] ?? moodOf({ status: a.status, failed: false, idleSince: null, now: 0 });
    if (!(a.space in marks) || URGENCY.indexOf(mood) < URGENCY.indexOf(marks[a.space])) marks[a.space] = mood;
  }
  return marks;
}

export const menuRows = (spaces, currentId) => spaces.map((s) => ({ id: s.id, name: s.name, current: s.id === currentId }));

// Cut text to about `lines` lines of `px` width (CJK glyphs count as full width), ending in … when cut.
export function clipLines(text, px, lines = 2, charPx = 12) {
  let budget = px * lines;
  let out = "";
  for (const ch of text) {
    const w = ch.codePointAt(0) >= 0x2e80 ? charPx : charPx / 2;
    if (budget < w + charPx) return `${out}…`;
    budget -= w;
    out += ch;
  }
  return out;
}

// First type → PokeRogue arena(s), as the arena table of the author's other personal project (23 places).
export const ARENAS = {
  normal: ["plains", "meadow"], fire: ["volcano"], water: ["sea", "lake"], electric: ["power_plant"],
  grass: ["grass", "forest"], ice: ["ice_cave", "snowy_forest"], fighting: ["dojo"], poison: ["swamp"],
  ground: ["desert", "badlands"], flying: ["mountain"], psychic: ["ruins"], bug: ["forest", "jungle"],
  rock: ["mountain", "rockycoast"], ghost: ["graveyard"], dragon: ["wasteland"], dark: ["abyss"],
  steel: ["factory"], fairy: ["fairy_cave"],
};

// The arena behind Pokédex number `dex`; two candidates are split by the agent key's hash, so it stays put. Unknown = plains.
export function arenaFor(dex, key) {
  const list = ARENAS[FIRST_TYPE[dex - 1]] ?? ["plains"];
  return list[hashString(String(key)) % list.length];
}

// Arena art at the pinned commit: backgrounds 320×180; platforms 320×132 whose opaque part lies inside BOX in all 23
// (grass tufts on some), the ellipse itself is TOP in all 23. Measured from the files on 2026-11-30.
const BG = { w: 320, h: 180 };
const PLAT = { w: 320, h: 132, box: { x: 147, y: 47, w: 138, h: 47 }, top: { x: 152, y: 58, w: 128, h: 32 } };

// Background cropped to cover a W×H room; platform scaled by k, centred, its ellipse ending 1px above the bottom;
// band = where feet may stand on it (middle half of the ellipse's height, 3/4 of its width).
export function arenaRoom(W, H, k) {
  const s = Math.max(W / BG.w, H / BG.h);
  const [bw, bh] = [Math.round(BG.w * s), Math.round(BG.h * s)];
  const { box, top } = PLAT;
  const [ecx, ecy, ehw, ehh] = [W / 2, H - 1 - (top.h * k) / 2, (top.w * k) / 2, (top.h * k) / 2];
  const left = Math.round(ecx - (top.x + top.w / 2 - box.x) * k);
  const y = Math.round(H - 1 - (top.y + top.h - box.y) * k);
  return {
    bg: { left: Math.round((W - bw) / 2), top: Math.round((H - bh) / 2), w: bw, h: bh },
    plat: { left, top: y, w: Math.round(box.w * k), h: Math.round(box.h * k), img: { left: -Math.round(box.x * k), top: -Math.round(box.y * k), w: Math.round(PLAT.w * k), h: Math.round(PLAT.h * k) } },
    band: { x0: ecx - ehw * 0.75, x1: ecx + ehw * 0.75, y0: ecy - ehh / 2, y1: ecy + ehh / 2 },
  };
}

// Feet range inside the room (must hold) and on the platform (when it can): the overlap, else the room's bound nearest the band.
export function onPlatform(floor, band) {
  const span = (a0, a1, b0, b1) => {
    const [lo, hi] = [Math.max(a0, b0), Math.min(a1, b1)];
    if (lo <= hi) return [lo, hi];
    const p = b1 < a0 ? a0 : a1;
    return [p, p];
  };
  const [x0, x1] = span(floor.x0, floor.x1, band.x0, band.x1);
  const [y0, y1] = span(floor.y0, floor.y1, band.y0, band.y1);
  return { x0, x1, y0, y1 };
}
