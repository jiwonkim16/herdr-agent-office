import test from "node:test";
import assert from "node:assert/strict";
import { isOfficeAgent, nextIdleSince, moodOf, shouldRunFrames, officeShown, cleanTitle, bubbleText, labelOf, padDex, parseAnimData, resolveAnim, parseSipsSize, scaleFor, sheetRow, frameCount, cropOffset, failedFromTail } from "../mods/agent-office/logic.js";

test("only claude-code and codex", () => {
  assert.equal(isOfficeAgent({ app: "claude-code" }), true);
  assert.equal(isOfficeAgent({ app: "codex" }), true);
  assert.equal(isOfficeAgent({ app: "pi" }), false);
  assert.equal(isOfficeAgent({ app: null }), false);
});
test("idle since", () => {
  assert.equal(nextIdleSince(undefined, "idle", undefined, 1000), null);
  assert.equal(nextIdleSince("working", "idle", undefined, 1000), 1000);
  assert.equal(nextIdleSince("done", "idle", undefined, 1000), 1000);
  assert.equal(nextIdleSince("idle", "idle", 500, 1000), 500);
  assert.equal(nextIdleSince("idle", "working", 500, 1000), undefined);
});
test("mood priority", () => {
  const now = 10_000_000;
  assert.equal(moodOf({ status: "blocked", failed: true, idleSince: null, now }), "failed");
  assert.equal(moodOf({ status: "working", failed: true, idleSince: null, now }), "working");
  assert.equal(moodOf({ status: "blocked", failed: false, idleSince: null, now }), "blocked");
  assert.equal(moodOf({ status: "done", failed: false, idleSince: null, now }), "done");
  assert.equal(moodOf({ status: "idle", failed: false, idleSince: now - 179_999, now }), "done");
  assert.equal(moodOf({ status: "idle", failed: false, idleSince: now - 180_000, now }), "sleep");
  assert.equal(moodOf({ status: "idle", failed: false, idleSince: null, now }), "sleep");
});
test("frame timer only when working and visible", () => {
  assert.equal(shouldRunFrames(["sleep", "working"], true), true);
  assert.equal(shouldRunFrames(["sleep", "done"], true), false);
  assert.equal(shouldRunFrames(["working"], false), false);
  assert.equal(shouldRunFrames(["working"], undefined), false);
});
test("office shown", () => {
  const tree = (sidebar, office = {}) => ({ id: "root", children: [{ id: "sidebar", size: { px: 268 }, ...sidebar, children: [{ id: "office", ...office }] }] });
  assert.equal(officeShown(tree({})), true);
  assert.equal(officeShown(tree({ hidden: true })), false);
  assert.equal(officeShown(tree({ size: { px: 76 } })), false);
  assert.equal(officeShown(tree({}, { hidden: true })), false);
  assert.equal(officeShown(null), true);
});
test("title cleaning and bubble text", () => {
  assert.equal(cleanTitle("✳ 증평 빅데이터 분석·현황 페이지 진행 현황"), "증평 빅데이터 분석·현황 페이지 진행 현황");
  assert.equal(cleanTitle("⠋ - Thinking"), "Thinking");
  assert.equal(cleanTitle("[ ! ] fix login"), "fix login");
  assert.equal(cleanTitle("[web] login"), "[web] login");
  const p = { name: "Codex", key: "codex" };
  assert.equal(bubbleText({ title: "codex", address: "t9", program: p }), null);
  assert.equal(bubbleText({ title: "✳ ~/work/app", address: "t9", program: p }), null);
  assert.equal(bubbleText({ title: "me@host: ~", address: "t9", program: p }), null);
  assert.equal(bubbleText({ title: "t9", address: "t9", program: p }), null);
  assert.equal(bubbleText({ title: "✳ ", address: "t9", program: p }), null);
  assert.equal(bubbleText({ title: "✳ Refactor auth", address: "t9", program: p }), "Refactor auth");
});
test("label order", () => {
  const a = { pane_name: null, space_name: "jptour", address: "t1" };
  assert.equal(labelOf({ ...a, pane_name: "api" }, { named: true, name: "fix" }), "api");
  assert.equal(labelOf(a, { named: true, name: "fix" }), "fix");
  assert.equal(labelOf(a, { named: false, name: "2" }), "jptour");
  assert.equal(labelOf({ ...a, space_name: "" }, undefined), "t1");
});

const XML = `<AnimData><Anims>
<Anim><Name>Walk</Name><FrameWidth>32</FrameWidth><FrameHeight>40</FrameHeight>
<Durations><Duration>8</Duration><Duration>10</Duration><Duration>8</Duration><Duration>10</Duration></Durations></Anim>
<Anim><Name>Idle</Name><CopyOf>Walk</CopyOf></Anim>
<Anim><Name>Sleep</Name><FrameWidth>32</FrameWidth><FrameHeight>24</FrameHeight><Durations><Duration>30</Duration><Duration>35</Duration></Durations></Anim>
<Anim><Name>LoopA</Name><CopyOf>LoopB</CopyOf></Anim><Anim><Name>LoopB</Name><CopyOf>LoopA</CopyOf></Anim>
</Anims></AnimData>`;
test("anim data", () => {
  const a = parseAnimData(XML);
  assert.deepEqual(a.Walk, { name: "Walk", copyOf: null, fw: 32, fh: 40, durations: [8, 10, 8, 10] });
  assert.equal(resolveAnim(a, "Idle").name, "Walk");
  assert.equal(resolveAnim(a, "LoopA"), null);
  assert.equal(resolveAnim(a, "Missing"), null);
  assert.deepEqual(parseAnimData("not xml"), {});
  assert.equal(padDex(25), "0025");
});
test("sheet geometry", () => {
  assert.deepEqual(parseSipsSize("/x/Walk-Anim.png\n  pixelWidth: 128\n  pixelHeight: 320\n"), { w: 128, h: 320 });
  assert.equal(parseSipsSize("Error"), null);
  assert.equal(scaleFor(40), 2);
  assert.equal(scaleFor(64), 2);
  assert.equal(scaleFor(65), 1);
  assert.equal(sheetRow(8, "right"), 2);
  assert.equal(sheetRow(8, "left"), 6);
  assert.equal(sheetRow(1, "left"), 0);
  assert.equal(sheetRow(8, "sleep"), 0);
  assert.equal(frameCount({ fw: 32, durations: [8, 10, 8, 10] }, 128), 4);
  assert.equal(frameCount({ fw: 32, durations: [8, 10, 8, 10, 9] }, 128), 4);
  assert.equal(frameCount({ fw: 32, durations: [] }, 128), 1);
  assert.deepEqual(cropOffset(32, 40, 3, 6, 2), { left: -192, top: -480 });
});

const J = (o) => JSON.stringify(o);
const meta = [J({ type: "attachment" }), J({ type: "last-prompt" }), J({ type: "api-request" }), J({ type: "cost-state" })];
const ok = J({ type: "assistant", message: { role: "assistant", stop_reason: "end_turn", content: [{ type: "text", text: "done" }] } });
const apiErr = J({ type: "assistant", isApiErrorMessage: true, error: "x", message: { role: "assistant", model: "<synthetic>", stop_reason: "stop_sequence", content: [] } });
const refusal = J({ type: "assistant", message: { role: "assistant", stop_reason: "refusal", content: [] } });
const interrupted = J({ type: "user", message: { role: "user", content: [{ type: "text", text: "[Request interrupted by user]" }] } });
const interruptedStr = J({ type: "user", message: { role: "user", content: "[Request interrupted by user for tool use]" } });
const toolResult = J({ type: "user", message: { role: "user", content: [{ type: "tool_result", content: "[Request interrupted" }] } });
const side = J({ type: "assistant", isSidechain: true, isApiErrorMessage: true, message: { stop_reason: "stop_sequence" } });
test("failure from transcript tail", () => {
  assert.equal(failedFromTail([ok, apiErr, ...meta].join("\n")), true);
  assert.equal(failedFromTail([ok, refusal, ...meta].join("\n")), true);
  assert.equal(failedFromTail([ok, interrupted, ...meta].join("\n")), true);
  assert.equal(failedFromTail([ok, interruptedStr].join("\n")), true);
  assert.equal(failedFromTail([apiErr, ok, ...meta].join("\n")), false);
  assert.equal(failedFromTail([ok, toolResult].join("\n")), false);
  assert.equal(failedFromTail([ok, side].join("\n")), false);
  assert.equal(failedFromTail([...meta].join("\n")), false);
  assert.equal(failedFromTail(""), false);
  assert.equal(failedFromTail([interrupted, ok.slice(0, 20)].join("\n")), true);
});
