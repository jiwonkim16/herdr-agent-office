// Pure reading of a Claude Code transcript tail (jsonl) and the dialogue lines built from it. No herdr import.
import { dialogueParts } from "./party-logic.js";

const cut = (s, n) => {
  const cs = [...s];
  return cs.length > n ? `${cs.slice(0, n - 1).join("")}…` : s;
};
const firstLine = (s) => (s.split("\n").find((l) => l.trim()) ?? "").trim();
const base = (p) => (typeof p === "string" ? p.split(/[\\/]/).filter(Boolean).pop() ?? "" : "");

function parse(line) {
  try {
    const r = JSON.parse(line);
    return r && typeof r === "object" ? r : null;
  } catch {
    return null;
  }
}

// The part of a tool's input worth showing, 60 characters at most; null when there is none.
function argOf(name, input = {}) {
  const v =
    name === "Bash" ? firstLine(String(input.command ?? ""))
    : ["Edit", "Write", "Read", "MultiEdit", "NotebookEdit"].includes(name) ? base(input.file_path ?? input.notebook_path)
    : name === "Grep" || name === "Glob" ? input.pattern
    : name === "Task" || name === "Agent" ? input.description
    : name === "WebFetch" ? input.url
    : name === "WebSearch" ? input.query
    : null;
  return typeof v === "string" && v ? cut(v, 60) : null;
}

// First sentence: up to . ? ! followed by a space or the end, or the first line break; 80 characters at most.
const firstSentence = (s) => cut((s.trim().match(/^[^\n]*?[.?!](?=\s|$)|^[^\n]*/)?.[0] ?? "").trim(), 80);

const textsOf = (c) => (typeof c === "string" ? [c] : Array.isArray(c) ? c.filter((p) => p?.type === "text" && typeof p.text === "string").map((p) => p.text) : []);

const SKIP_TAGS = /^<(command-|system-reminder|local-command-)/;

// A person's message: not meta, no tool result, not a tag (command output, reminders) or an interrupt note.
function promptOf(rec) {
  const c = rec.message?.content;
  if (rec.isMeta || (Array.isArray(c) && c.some((p) => p?.type === "tool_result"))) return null;
  const text = textsOf(c).join("\n").trim();
  if (!text || SKIP_TAGS.test(text) || text.startsWith("[Request interrupted")) return null;
  return firstLine(text);
}

// Facts from the last lines of a transcript. Only user/assistant records of the main chain count;
// broken lines are skipped. The text never leaves memory.
export function transcriptFacts(tailText) {
  const recs = String(tailText ?? "").split("\n").map(parse).filter(Boolean);
  const facts = { tool: null, pending: null, lastText: null, lastPrompt: null, todos: null, tokens: null, error: null };
  const answered = new Set();
  let sawText = false;
  let sawLast = false; // the last user/assistant record decides error
  for (let i = recs.length - 1; i >= 0; i--) {
    const rec = recs[i];
    if (rec.type === "last-prompt" && facts.lastPrompt === null && typeof rec.lastPrompt === "string") facts.lastPrompt = firstLine(rec.lastPrompt) || null;
    if (rec.isSidechain === true || (rec.type !== "user" && rec.type !== "assistant")) continue;
    const c = rec.message?.content;
    if (rec.type === "user") {
      if (!sawLast) {
        sawLast = true;
        if (textsOf(c).some((t) => t.startsWith("[Request interrupted"))) facts.error = "작업이 중단됐어요";
      }
      if (Array.isArray(c)) for (const p of c) if (p?.type === "tool_result") answered.add(p.tool_use_id);
      if (facts.lastPrompt === null) facts.lastPrompt = promptOf(rec);
      continue;
    }
    if (!sawLast) {
      sawLast = true;
      if (rec.isApiErrorMessage === true) facts.error = cut(firstLine(textsOf(c).join("\n")) || "API 오류", 80);
      else if (rec.message?.stop_reason === "refusal") facts.error = "응답이 거절됐어요";
      else if (rec.message?.stop_reason === "max_tokens") facts.error = "응답이 길어 끊겼어요";
    }
    const u = rec.message?.usage;
    const n = (v) => (Number.isFinite(v) ? v : 0);
    const sum = u ? n(u.input_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens) : 0;
    if (facts.tokens === null && sum > 0) facts.tokens = sum;
    for (const p of Array.isArray(c) ? [...c].reverse() : []) {
      if (p?.type === "text" && typeof p.text === "string" && p.text.trim()) {
        if (facts.lastText === null) facts.lastText = firstSentence(p.text.trim().replace(/^[#*`>\-\s]+/, "")) || null;
        sawText = true;
      }
      if (p?.type !== "tool_use" || typeof p.name !== "string") continue;
      const t = { name: p.name, arg: argOf(p.name, p.input ?? {}) };
      // The tool counts only while it is newer than the last text.
      if (!sawText && facts.tool === null) facts.tool = t;
      if (facts.pending === null && !answered.has(p.id)) facts.pending = t;
      if (facts.todos === null && p.name === "TodoWrite" && Array.isArray(p.input?.todos)) {
        const list = p.input.todos;
        facts.todos = { done: list.filter((x) => x?.status === "completed").length, total: list.length };
      }
    }
  }
  return facts;
}

const KO = {
  Bash: "명령 실행", Edit: "파일 수정", Write: "파일 수정", MultiEdit: "파일 수정", NotebookEdit: "파일 수정",
  Read: "파일 읽기", Grep: "검색", Glob: "검색", Task: "하위 에이전트 실행", Agent: "하위 에이전트 실행",
  WebFetch: "웹 조회", WebSearch: "웹 조회",
};
const toolName = (t) => KO[t.name] ?? t.name;
const toolArg = (t) => (t.arg && (t.name === "Grep" || t.name === "Glob") ? `"${t.arg}"` : t.arg);
const toolLine = (t) => (t.arg ? `${toolName(t)}: ${toolArg(t)}` : toolName(t));

// The dialogue box's lines. facts null (Codex, read failed) or private = the fixed wording on line 1 and no page 2;
// line 2 keeps what is not conversation text (elapsed, todo count, branch).
export function dialogueInfo(agent, mood, facts, { private: hide = false, now = 0, since = null, branch = null } = {}) {
  const { speaker, text } = dialogueParts(agent, mood);
  const f = hide ? null : facts;
  const line1 =
    !f ? text
    : mood === "working" ? (f.tool ? toolLine(f.tool) : f.lastText ?? text)
    : mood === "blocked" ? (f.pending ? `${toolName(f.pending)} 허락을 기다려요${f.pending.arg ? `: ${toolArg(f.pending)}` : ""}` : text)
    : mood === "waiting" || mood === "done" ? f.lastText ?? text
    : mood === "failed" ? f.error ?? text
    : text;
  const mins = since === null ? 0 : Math.floor((now - since) / 60000);
  const line2 = [
    mins >= 1 ? `${mins}분째` : null,
    facts?.todos ? `할 일 ${facts.todos.done}/${facts.todos.total}` : null,
    f?.tokens ? `컨텍스트 ${Math.round(f.tokens / 1000)}k` : null,
    branch || null,
  ].filter(Boolean).join(" · ");
  return { speaker, line1, line2, page2: f?.lastPrompt ? `받은 요청: ${f.lastPrompt}` : "" };
}
