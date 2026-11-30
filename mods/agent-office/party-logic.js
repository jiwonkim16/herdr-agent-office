import { isOfficeAgent, cleanTitle } from "./logic.js";

// Rows in agents() order; live children (and deeper) sit right under their top ancestor at depth 1.
export function partyRows(agents, terminals) {
  const parentOf = new Map(terminals.filter((t) => t.state === "live" && t.parent).map((t) => [t.address, t.parent]));
  const listed = new Set(agents.map((a) => a.address));
  const rootOf = (address) => {
    let top = null;
    for (let cur = parentOf.get(address), n = 0; cur && n < 100; cur = parentOf.get(cur), n++) if (listed.has(cur)) top = cur;
    return top;
  };
  const roots = [];
  const kids = new Map();
  for (const a of agents) {
    const top = rootOf(a.address);
    if (top === null) roots.push(a);
    else kids.set(top, [...(kids.get(top) ?? []), a]);
  }
  return roots.flatMap((a) => [a, ...(kids.get(a.address) ?? []).map((k) => ({ ...k, child: true }))]).map((a) => ({
    address: a.address,
    depth: a.child ? 1 : 0,
    pokemon: isOfficeAgent(a),
  }));
}

export const speakerOf = (agents) =>
  agents.find((a) => a.focused === true)?.address ?? agents.reduce((m, a) => (m === null || a.seq > m.seq ? a : m), null)?.address ?? null;

export function dialogueLine(agent, mood) {
  const title = cleanTitle(agent.title);
  const text =
    mood === "blocked" ? `확인이 필요해요! — ${title}`
    : mood === "failed" ? `문제가 생겼어요 — ${title}`
    : mood === "done" ? `다 했어요 — ${title}`
    : mood === "sleep" ? "zZ…"
    : title;
  return `${agent.space_name}: ${text}`;
}

export function typePlan(text, maxMs = 1000, minStepMs = 30) {
  const steps = [...text].length;
  if (steps === 0) return { steps: 0, stepMs: 0 };
  return { steps, stepMs: Math.max(1, Math.min(minStepMs, Math.floor(maxMs / steps))) };
}

export const isRail = (width) => width < 120;

export const menuRows = (spaces, currentId) => spaces.map((s) => ({ id: s.id, name: s.name, current: s.id === currentId }));
