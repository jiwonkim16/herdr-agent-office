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
