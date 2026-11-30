import { isOfficeAgent, cleanTitle } from "./logic.js";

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

// Per space id: "blocked" when an agent there waits on you, else "working" when one works; absent otherwise.
export function spaceMarks(agents) {
  const marks = {};
  for (const a of agents) {
    if (a.status === "blocked") marks[a.space] = "blocked";
    else if (a.status === "working" && !marks[a.space]) marks[a.space] = "working";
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
