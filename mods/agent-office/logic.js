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
