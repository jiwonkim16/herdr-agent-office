import test from "node:test";
import assert from "node:assert/strict";
import { transcriptFacts, dialogueInfo } from "../mods/agent-office/transcript.js";

// Synthetic records shaped like Claude Code's jsonl (one content block per assistant record).
const J = (o) => JSON.stringify(o);
const use = (id, name, input) => J({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id, name, input }] } });
const result = (id) => J({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "ok" }] } });
const say = (text, extra = {}, rec = {}) => J({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text }], ...extra }, ...rec });
const ask = (content, extra = {}) => J({ type: "user", message: { role: "user", content }, ...extra });
const tail = (...lines) => lines.join("\n");
const agent = { address: "t1", space_name: "web", title: "✳ 로그인 고치기" };

test("transcriptFacts: tool args per tool, 60 characters at most", () => {
  const arg = (name, input) => transcriptFacts(use("a", name, input)).tool;
  assert.deepEqual(arg("Bash", { command: "pnpm dev:up\necho done" }), { name: "Bash", arg: "pnpm dev:up" });
  assert.equal(arg("Edit", { file_path: "/x/y/party.js" }).arg, "party.js");
  assert.equal(arg("Write", { file_path: "/x/a.md" }).arg, "a.md");
  assert.equal(arg("Read", { file_path: "/x/README.md" }).arg, "README.md");
  assert.equal(arg("Grep", { pattern: "moodOf" }).arg, "moodOf");
  assert.equal(arg("Glob", { pattern: "**/*.js" }).arg, "**/*.js");
  assert.equal(arg("Task", { description: "find callers" }).arg, "find callers");
  assert.equal(arg("Agent", { description: "review" }).arg, "review");
  assert.equal(arg("WebFetch", { url: "https://a.dev" }).arg, "https://a.dev");
  assert.equal(arg("WebSearch", { query: "gpui" }).arg, "gpui");
  assert.equal(arg("Foo", { x: 1 }).arg, null);
  const long = arg("Bash", { command: "x".repeat(100) }).arg;
  assert.equal([...long].length, 60);
  assert.ok(long.endsWith("…"));
});

test("dialogueInfo: tool lines in Korean while working", () => {
  const line = (name, input) => dialogueInfo(agent, "working", transcriptFacts(use("a", name, input))).line1;
  assert.equal(line("Bash", { command: "pnpm dev:up" }), "명령 실행: pnpm dev:up");
  assert.equal(line("Edit", { file_path: "/r/party.js" }), "파일 수정: party.js");
  assert.equal(line("MultiEdit", { file_path: "/r/a.js" }), "파일 수정: a.js");
  assert.equal(line("Read", { file_path: "/r/README.md" }), "파일 읽기: README.md");
  assert.equal(line("Grep", { pattern: "moodOf" }), '검색: "moodOf"');
  assert.equal(line("Task", {}), "하위 에이전트 실행");
  assert.equal(line("WebSearch", {}), "웹 조회");
  assert.equal(line("Skill", { skill: "x" }), "Skill");
});

test("pending: the last tool_use without a result, matched by id", () => {
  const f = transcriptFacts(tail(use("a", "Read", { file_path: "/a.js" }), use("b", "Bash", { command: "rm -rf dist" }), result("a")));
  assert.deepEqual(f.pending, { name: "Bash", arg: "rm -rf dist" });
  assert.equal(dialogueInfo(agent, "blocked", f).line1, "명령 실행 허락을 기다려요: rm -rf dist");
  assert.equal(transcriptFacts(tail(use("a", "Bash", { command: "ls" }), result("a"))).pending, null);
  // No pending: the fixed wording.
  assert.equal(dialogueInfo(agent, "blocked", transcriptFacts(tail(use("a", "Bash", {}), result("a")))).line1, "확인이 필요해요! — 로그인 고치기");
});

test("tool counts only while newer than the last text", () => {
  const f = transcriptFacts(tail(use("a", "Bash", { command: "ls" }), result("a"), say("다 고쳤어요. 테스트도 통과해요.")));
  assert.equal(f.tool, null);
  assert.equal(dialogueInfo(agent, "working", f).line1, "다 고쳤어요.");
});

test("lastText: first sentence of the last answer, 80 characters", () => {
  const first = (text) => transcriptFacts(say(text)).lastText;
  assert.equal(first("party.js를 고쳤어요. 다음은 테스트예요."), "party.js를 고쳤어요.");
  assert.equal(first("끝났나요? 네"), "끝났나요?");
  assert.equal(first("첫 줄\n둘째 줄"), "첫 줄");
  assert.equal(first("마침표 없음"), "마침표 없음");
  assert.equal([...first("가".repeat(100))].length, 80);
  const f = transcriptFacts(tail(say("예전 답."), say("새 답. 더")));
  assert.equal(dialogueInfo(agent, "done", f).line1, "새 답.");
  assert.equal(dialogueInfo(agent, "waiting", f).line1, "새 답.");
});

test("lastPrompt: the last person's message, skipping tool results, tags, meta and interrupts", () => {
  const f = transcriptFacts(
    tail(
      ask("로그인 버튼 고쳐줘\n자세히는…"),
      ask("<command-name>/clear</command-name>"),
      ask("hidden", { isMeta: true }),
      ask([{ type: "text", text: "[Request interrupted by user]" }]),
      use("a", "Bash", {}),
      result("a"),
    ),
  );
  assert.equal(f.lastPrompt, "로그인 버튼 고쳐줘");
  assert.equal(dialogueInfo(agent, "working", f).page2, "받은 요청: 로그인 버튼 고쳐줘");
  // Prompt out of the window: the last-prompt record stands in.
  assert.equal(transcriptFacts(J({ type: "last-prompt", lastPrompt: "배포해줘" })).lastPrompt, "배포해줘");
});

test("todos: the latest TodoWrite's completed/total", () => {
  const todo = (id, ...st) => use(id, "TodoWrite", { todos: st.map((status) => ({ content: "x", status })) });
  const f = transcriptFacts(tail(todo("a", "completed", "pending"), result("a"), todo("b", "completed", "completed", "in_progress", "pending", "pending"), result("b")));
  assert.deepEqual(f.todos, { done: 2, total: 5 });
  assert.equal(transcriptFacts(say("hi")).todos, null);
});

test("tokens: input + cache read + cache creation of the last usage", () => {
  const usage = (n) => J({ type: "assistant", message: { role: "assistant", content: [], usage: { input_tokens: n, cache_read_input_tokens: 70000, cache_creation_input_tokens: 5600, output_tokens: 9 } } });
  const f = transcriptFacts(tail(usage(1), usage(400)));
  assert.equal(f.tokens, 76000);
  assert.equal(dialogueInfo(agent, "working", f).line2, "컨텍스트 76k");
});

test("error: API error text, refusal, interrupt", () => {
  const api = transcriptFacts(say("API Error: 529 overloaded\nmore", {}, { isApiErrorMessage: true }));
  assert.equal(api.error, "API Error: 529 overloaded");
  assert.equal(dialogueInfo(agent, "failed", api).line1, "API Error: 529 overloaded");
  assert.equal(transcriptFacts(J({ type: "assistant", isApiErrorMessage: true, message: { content: [{ type: "text", text: "API Error: 500" }] } })).error, "API Error: 500");
  assert.equal(transcriptFacts(say("no", { stop_reason: "refusal" })).error, "응답이 거절됐어요");
  assert.equal(transcriptFacts(say("cut", { stop_reason: "max_tokens" })).error, "응답이 길어 끊겼어요");
  assert.equal(transcriptFacts(ask([{ type: "text", text: "[Request interrupted by user]" }])).error, "작업이 중단됐어요");
  // An error followed by a normal answer is over.
  assert.equal(transcriptFacts(tail(say("API Error", {}, { isApiErrorMessage: true }), say("괜찮아요."))).error, null);
  assert.equal(dialogueInfo(agent, "failed", transcriptFacts("")).line1, "문제가 생겼어요 — 로그인 고치기");
});

test("broken lines, other record types and sidechains are skipped; empty input gives empty facts", () => {
  const empty = { tool: null, pending: null, lastText: null, lastPrompt: null, todos: null, tokens: null, error: null };
  assert.deepEqual(transcriptFacts(""), empty);
  assert.deepEqual(transcriptFacts(null), empty);
  assert.deepEqual(transcriptFacts("{not json\n42\nnull"), empty);
  const blob = J({ type: "api-request-blob", message: { role: "assistant", content: [{ type: "tool_use", id: "z", name: "Bash", input: { command: "x" } }] } });
  const side = J({ type: "assistant", isSidechain: true, message: { content: [{ type: "text", text: "sub." }] } });
  const f = transcriptFacts(tail(say("본선."), "{broken", blob, side));
  assert.equal(f.pending, null);
  assert.equal(f.lastText, "본선.");
});

test("dialogueInfo: line 2 joins elapsed, todos, context, branch; under a minute is left out", () => {
  const f = transcriptFacts(tail(use("a", "TodoWrite", { todos: [{ status: "completed" }, { status: "pending" }] }), J({ type: "assistant", message: { content: [], usage: { input_tokens: 76000 } } })));
  const at = (ms, branch) => dialogueInfo(agent, "working", f, { now: ms, since: 0, branch }).line2;
  assert.equal(at(12 * 60000 + 5, "feature/fe-bigdata"), "12분째 · 할 일 1/2 · 컨텍스트 76k · feature/fe-bigdata");
  assert.equal(at(59000, null), "할 일 1/2 · 컨텍스트 76k");
});

test("dialogueInfo: no facts (Codex, read failed) = the fixed wording, elapsed and branch only", () => {
  const info = dialogueInfo(agent, "done", null, { now: 180000, since: 0, branch: "main" });
  assert.deepEqual(info, { speaker: "web", line1: "다 했어요 — 로그인 고치기", line2: "3분째 · main", page2: "" });
  assert.equal(dialogueInfo(agent, "sleep", transcriptFacts(say("hi."))).line1, "zZ…");
});

test("dialogueInfo: private = fixed line 1, no context, empty page 2; todo count stays", () => {
  const f = transcriptFacts(
    tail(ask("비밀 요청"), use("t", "TodoWrite", { todos: [{ status: "completed" }] }), J({ type: "assistant", message: { content: [], usage: { input_tokens: 5000 } } }), use("b", "Bash", { command: "cat secret" })),
  );
  const info = dialogueInfo(agent, "blocked", f, { private: true, now: 120000, since: 0, branch: "dev" });
  assert.deepEqual(info, { speaker: "web", line1: "확인이 필요해요! — 로그인 고치기", line2: "2분째 · 할 일 1/1 · dev", page2: "" });
});

test("a request that starts with < counts unless it is a known tag", () => {
  assert.equal(transcriptFacts(tail(ask("<div>를 고쳐줘"), ask("<command-name>/clear</command-name>"), ask("<system-reminder>x</system-reminder>"))).lastPrompt, "<div>를 고쳐줘");
});

test("lastText loses leading markdown marks", () => {
  assert.equal(transcriptFacts(say("## 제목입니다. 다음")).lastText, "제목입니다.");
  assert.equal(transcriptFacts(say("- **굵게** 쓴 답")).lastText, "굵게** 쓴 답");
});

test("tokens: non-numeric usage values count as zero", () => {
  const u = J({ type: "assistant", message: { content: [], usage: { input_tokens: "5", cache_read_input_tokens: 3000 } } });
  assert.equal(transcriptFacts(u).tokens, 3000);
});
