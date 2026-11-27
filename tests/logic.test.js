import test from "node:test";
import assert from "node:assert/strict";
import { isOfficeAgent, nextIdleSince, moodOf, shouldRunFrames, officeShown, cleanTitle, bubbleText, labelOf, padDex, parseAnimData, resolveAnim, parseSipsSize, scaleFor, sheetRow, frameCount, cropOffset, failedFromTail, hashString, assignPokemon, prunePicks, overlappingIds, pickBubbles, clampToFloor, randomTarget, walkDuration, positionAt, facing, floorFor, bubbleBox, nextFailCheck, keepFailure } from "../mods/agent-office/logic.js";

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
test("pokemon assignment", () => {
  const list = [{ address: "t1", pane: "p1" }, { address: "t2", pane: "p2" }, { address: "t3", pane: null }];
  const r = assignPokemon(list, { p1: 25 });
  assert.equal(r.ids.t1, 25);
  assert.equal(r.ids.t2, assignPokemon(list, { p1: 25 }).ids.t2);
  assert.deepEqual(Object.keys(r.fresh), ["p2"]);
  assert.notEqual(r.ids.t2, 25);
  assert.equal(new Set(Object.values(r.ids)).size, 3);
  assert.equal(assignPokemon([{ address: "t1", pane: "p1" }], { p1: 999 }).ids.t1 >= 1, true);
  const late = [{ address: "t0", pane: "p0" }, { address: "t1", pane: "p1" }];
  const lateSaved = { p1: hashString("p0") % 151 + 1 };
  const rl = assignPokemon(late, lateSaved);
  assert.equal(rl.ids.t1, lateSaved.p1);
  assert.notEqual(rl.ids.t0, rl.ids.t1);
  assert.deepEqual(Object.keys(rl.fresh), ["p0"]);
  const many = Array.from({ length: 152 }, (_, i) => ({ address: `t${i}`, pane: `p${i}` }));
  const rm = assignPokemon(many, {});
  const ids = Object.values(rm.ids);
  assert.equal(ids.every((n) => n >= 1 && n <= 151), true);
  assert.equal(new Set(ids).size, 151);
  assert.equal(Object.keys(rm.fresh).length, 151); // the duplicate is not saved
});
test("assignment: empty pane is not saved", () => {
  const r = assignPokemon([{ address: "t1", pane: "" }, { address: "t2", pane: null }, { address: "t3", pane: "p3" }], {});
  assert.deepEqual(Object.keys(r.fresh), ["p3"]);
  assert.equal(r.ids.t1 >= 1 && r.ids.t1 <= 151, true);
});
test("prune picks", () => {
  const picks = Object.fromEntries(Array.from({ length: 305 }, (_, i) => [`p${i}`, 1]));
  const out = prunePicks(picks);
  assert.equal(Object.keys(out).length, 300);
  assert.equal("p0" in out, false);
  assert.equal("p304" in out, true);
});
test("overlap and bubbles", () => {
  const a = { id: "a", x: 0, y: 0, w: 50, h: 20, seq: 1 };
  const b = { id: "b", x: 40, y: 0, w: 50, h: 20, seq: 5 };
  const c = { id: "c", x: 200, y: 0, w: 50, h: 20, seq: 2 };
  assert.deepEqual([...overlappingIds([a, b, c])].sort(), ["a", "b"]);
  assert.deepEqual([...pickBubbles([a, b, c])].sort(), ["b", "c"]);
});
test("movement", () => {
  const floor = { x0: 20, y0: 60, x1: 240, y1: 190 };
  assert.deepEqual(clampToFloor({ x: 500, y: 0 }, floor), { x: 240, y: 60 });
  const t = randomTarget({ x: 100, y: 100 }, floor, () => 0.5);
  assert.equal(t.x >= 20 && t.x <= 240 && t.y >= 60 && t.y <= 190, true);
  assert.deepEqual(randomTarget({ x: 100, y: 100 }, floor, () => 2), { x: 240, y: 190 });
  // first candidate (130,125) equals cur -> redrawn once to (218,177)
  const seq = [0.5, 0.5, 0.9, 0.9];
  assert.deepEqual(randomTarget({ x: 130, y: 125 }, floor, () => seq.shift()), { x: 218, y: 177 });
  assert.equal(walkDuration({ x: 0, y: 0 }, { x: 30, y: 40 }), 1250);
  assert.equal(walkDuration({ x: 0, y: 0 }, { x: 0, y: 0 }), 1);
  const m = { from: { x: 0, y: 0 }, to: { x: 100, y: 50 }, start: 1000, dur: 1000 };
  assert.deepEqual(positionAt(m, 1500), { x: 50, y: 25 });
  assert.deepEqual(positionAt(m, 9999), { x: 100, y: 50 });
  assert.equal(facing(10, 50, "left"), "right");
  assert.equal(facing(50, 10, "right"), "left");
  assert.equal(facing(10, 10, "left"), "left");
});
test("floor", () => {
  const m = { pad: 4, wall: 34, label: 16 };
  assert.deepEqual(floorFor(268, 189, 104, 80, m), { x0: 56, y0: 84, x1: 212, y1: 169 });
  // room smaller than the box: a single point, never an inverted range
  const f = floorFor(50, 30, 104, 80, m);
  assert.equal(f.x1 >= f.x0 && f.y1 >= f.y0, true);
});
test("bubble box stays in the room", () => {
  assert.deepEqual(bubbleBox("ab", 100, 268), { x: 88, w: 25 });
  const long = bubbleBox("증평 빅데이터 분석·현황 페이지 진행 현황 정리", 30, 268);
  assert.deepEqual(long, { x: 8, w: 252 });
  const edge = bubbleBox("Refactor auth", 260, 268);
  assert.equal(edge.x + edge.w <= 260 && edge.x >= 8, true);
});
test("next failure check", () => {
  const now = 100_000;
  const A = (address, status, seq, app = "claude-code") => ({ address, status, seq, app });
  const none = new Set();
  // first seen beats status change beats periodic; working, codex and already-failed are never checked
  const last = new Map([["t2", { at: now - 1000, status: "idle" }], ["t3", { at: now - 30000, status: "done" }]]);
  const list = [A("t2", "done", 5), A("t3", "done", 1), A("t4", "idle", 9), A("t5", "working", 0), A("t6", "idle", 0, "codex")];
  assert.equal(nextFailCheck(list, last, {}, none, now).address, "t4");
  assert.equal(nextFailCheck(list, last, {}, new Set(["t4"]), now).address, "t2");
  assert.equal(nextFailCheck(list.slice(1, 2), last, {}, none, now).address, "t3");
  // same tier: the one waiting longest (lower seq, older check)
  assert.equal(nextFailCheck([A("t7", "idle", 8), A("t8", "idle", 3)], new Map(), {}, none, now).address, "t8");
  // periodic: 20 s after the last check, and not while asleep
  assert.equal(nextFailCheck([A("t3", "done", 1)], new Map([["t3", { at: now - 19999, status: "done" }]]), {}, none, now), null);
  assert.equal(nextFailCheck([A("t9", "idle", 1)], new Map([["t9", { at: now - 60000, status: "idle" }]]), { t9: "sleep" }, none, now), null);
  // but a status change is checked even asleep
  assert.equal(nextFailCheck([A("t9", "idle", 1)], new Map([["t9", { at: now - 1000, status: "working" }]]), { t9: "sleep" }, none, now).address, "t9");
});
test("late failure result", () => {
  assert.equal(keepFailure(true, "done", "done"), true);
  assert.equal(keepFailure(false, "done", "done"), false);
  assert.equal(keepFailure(true, "working", "done"), false);
  assert.equal(keepFailure(true, "done", "working"), false);
});
