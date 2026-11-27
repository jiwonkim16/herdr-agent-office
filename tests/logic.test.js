import test from "node:test";
import assert from "node:assert/strict";
import { isOfficeAgent, nextIdleSince, moodOf, shouldRunFrames, officeShown, cleanTitle, bubbleText, labelOf } from "../mods/agent-office/logic.js";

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
