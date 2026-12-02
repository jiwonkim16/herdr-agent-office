import test from "node:test";
import assert from "node:assert/strict";
import { ACT_ANIM, ACT_MS, ACT_REPEAT_MS, repeatsAct, actFrame, actWait, hpOf, waitedLabel, isOfficeAgent, nextIdleSince, moodOf, shouldRunFrames, cleanTitle, labelOf, padDex, parseAnimData, resolveAnim, parseSipsSize, scaleFor, sheetRow, facingRow, isMoving, frameCount, cropOffset, faceLayout, failedFromTail, hashString, assignPokemon, prunePicks, clampToFloor, randomTarget, walkDuration, positionAt, facing, cellFloor, nextFailCheck, keepFailure, pickPokemon, rerollPokemon, visibleRows, downloadsToStart, holdSprite } from "../mods/agent-party/logic.js";

test("only claude-code and codex", () => {
  assert.equal(isOfficeAgent({ app: "claude-code" }), true);
  assert.equal(isOfficeAgent({ app: "codex" }), true);
  assert.equal(isOfficeAgent({ app: "pi" }), false);
  assert.equal(isOfficeAgent({ app: null }), false);
});
test("idle since", () => {
  assert.equal(nextIdleSince(undefined, "idle", undefined, 1000), 1000);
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
  assert.equal(moodOf({ status: "idle", failed: true, idleSince: now - 60_000, now }), "failed");
  assert.equal(moodOf({ status: "idle", failed: false, idleSince: now - 60_000, now }), "waiting");
  assert.equal(moodOf({ status: "idle", failed: false, idleSince: now - 1_799_999, now }), "waiting");
  assert.equal(moodOf({ status: "idle", failed: false, idleSince: now - 1_800_000, now }), "sleep");
  assert.equal(moodOf({ status: "idle", failed: false, idleSince: null, now }), "waiting");
});
test("frame timer only when working and visible", () => {
  assert.equal(shouldRunFrames(["sleep", "working"], true), true);
  assert.equal(shouldRunFrames(["sleep", "done"], true), false);
  assert.equal(shouldRunFrames(["working"], false), false);
  assert.equal(shouldRunFrames(["working"], undefined), false);
});
test("title cleaning", () => {
  assert.equal(cleanTitle("✳ 주간 회의록 정리·요약 초안 작성"), "주간 회의록 정리·요약 초안 작성");
  assert.equal(cleanTitle("⠋ - Thinking"), "Thinking");
  assert.equal(cleanTitle("[ ! ] fix login"), "fix login");
  assert.equal(cleanTitle("[web] login"), "[web] login");
});
test("label order", () => {
  const a = { pane_name: null, space_name: "my-app", address: "t1" };
  assert.equal(labelOf({ ...a, pane_name: "api" }, { named: true, name: "fix" }), "api");
  assert.equal(labelOf(a, { named: true, name: "fix" }), "fix");
  assert.equal(labelOf(a, { named: false, name: "2" }), "my-app");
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
  assert.equal(scaleFor(40), 1);
  assert.equal(scaleFor(64), 1);
  assert.equal(scaleFor(65), 0.5);
  assert.equal(sheetRow(8, "right"), 2);
  assert.equal(sheetRow(8, "left"), 6);
  assert.equal(sheetRow(1, "left"), 0);
  assert.equal(sheetRow(8, "sleep"), 0);
  assert.equal(sheetRow(8, "down"), 0);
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
const maxTok = J({ type: "assistant", message: { role: "assistant", stop_reason: "max_tokens", content: [] } });
const interrupted = J({ type: "user", message: { role: "user", content: [{ type: "text", text: "[Request interrupted by user]" }] } });
const interruptedStr = J({ type: "user", message: { role: "user", content: "[Request interrupted by user for tool use]" } });
const toolResult = J({ type: "user", message: { role: "user", content: [{ type: "tool_result", content: "[Request interrupted" }] } });
const side = J({ type: "assistant", isSidechain: true, isApiErrorMessage: true, message: { stop_reason: "stop_sequence" } });
test("failure from transcript tail", () => {
  assert.equal(failedFromTail([ok, apiErr, ...meta].join("\n")), true);
  assert.equal(failedFromTail([ok, refusal, ...meta].join("\n")), true);
  assert.equal(failedFromTail([ok, maxTok, ...meta].join("\n")), true);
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
test("cellFloor: feet range keeps the reach inside the cell; too small = the middle", () => {
  const f = cellFloor({ x: 134, y: 95, w: 130, h: 90 }, { l: 52, r: 52, u: 60, d: 16 });
  assert.deepEqual(f, { x0: 186, x1: 212, y0: 155, y1: 169 });
  const s = cellFloor({ x: 0, y: 0, w: 20, h: 30 }, { l: 20, r: 20, u: 40, d: 16 });
  assert.deepEqual([s.x0, s.y0], [s.x1, s.y1]);
  assert.equal(s.x0, 10);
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
  assert.equal(nextFailCheck([A("t9", "idle", 1)], new Map([["t9", { at: now - 60000, status: "idle" }]]), { t9: "waiting" }, none, now).address, "t9");
  // but a status change is checked even asleep
  assert.equal(nextFailCheck([A("t9", "idle", 1)], new Map([["t9", { at: now - 1000, status: "working" }]]), { t9: "sleep" }, none, now).address, "t9");
});
test("late failure result", () => {
  assert.equal(keepFailure(true, "done", "done"), true);
  assert.equal(keepFailure(false, "done", "done"), false);
  assert.equal(keepFailure(true, "working", "done"), false);
  assert.equal(keepFailure(true, "done", "working"), false);
});

test("faceLayout: body centered in the cell; capped by scale; other sheets bottom-aligned", () => {
  const idle = { w: 320, h: 320, fw: 40, fh: 40 };
  const box = { x: 10, y: 5, w: 20, h: 10 };
  // fills the long side (40/20 = 2×) when scale allows
  const g = faceLayout(idle, box, idle, 2, 1, 40, Infinity);
  assert.deepEqual([g.left, g.top, g.w, g.h, g.imgLeft, g.imgTop, g.sheetW], [-20, 0, 80, 80, -80, -160, 640]);
  // scale cap: never bigger than 1.5×, body stays centered (20*1.5=30 wide in 40)
  const c = faceLayout(idle, box, idle, 0, 0, 40, 1.5);
  assert.equal(c.w, 60);
  assert.equal(c.left + box.x * 1.5 + (box.w * 1.5) / 2, 20);
  // a bigger walk frame shares the idle frame's bottom and center, so it does not jump
  const walk = { w: 400, h: 400, fw: 50, fh: 50 };
  const wl = faceLayout(idle, box, walk, 0, 0, 40, Infinity);
  assert.equal(wl.top + wl.h, g.top + g.h);
  assert.equal(wl.left + wl.w / 2, g.left + g.w / 2);
});
test("pickPokemon: overwrites and moves the pane to the newest place", () => {
  const out = pickPokemon({ p1: 1, p2: 2, p3: 3 }, "p1", 25);
  assert.deepEqual(Object.entries(out), [["p2", 2], ["p3", 3], ["p1", 25]]);
});
test("pickPokemon: prune keeps the fresh pick", () => {
  const out = pickPokemon({ p1: 1, p2: 2, p3: 3 }, "p1", 25, 2);
  assert.deepEqual(out, { p3: 3, p1: 25 });
});
test("rerollPokemon: skips used and current", () => {
  const used = Array.from({ length: 151 }, (_, i) => i + 1).filter((n) => n !== 7 && n !== 9);
  assert.equal(rerollPokemon(9, used, () => 0), 7);
  assert.equal(rerollPokemon(9, used, () => 0.99), 7);
});
test("rerollPokemon: null when nothing is free", () => {
  const all = Array.from({ length: 151 }, (_, i) => i + 1);
  assert.equal(rerollPokemon(1, all, Math.random), null);
});
test("visibleRows: the rows on screen plus one each side, clamped", () => {
  assert.deepEqual(visibleRows(0, 220, 44, 26), [0, 5]);
  assert.deepEqual(visibleRows(440, 220, 44, 26), [9, 15]);
  assert.deepEqual(visibleRows(26 * 44 - 220, 220, 44, 26), [20, 25]);
});
test("downloadsToStart: only rows on screen now, top first, up to the cap", () => {
  const all = () => true;
  // Rows 10..14 on screen (ids 61..90), 2 of 4 already running: 2 start, none from rows scrolled past.
  assert.deepEqual(downloadsToStart(10, 14, 6, 151, 2, 4, all), [61, 62]);
  assert.deepEqual(downloadsToStart(10, 14, 6, 151, 4, 4, all), []);
  // Loaded or failed-recently ids are skipped; the last row stops at 151.
  assert.deepEqual(downloadsToStart(24, 25, 6, 151, 0, 4, (n) => n !== 145), [146, 147, 148, 149]);
  assert.deepEqual(downloadsToStart(24, 25, 6, 151, 0, 9, all), [145, 146, 147, 148, 149, 150, 151]);
});
test("holdSprite: keeps the last shown sprite while a new number loads", () => {
  const held = {};
  assert.equal(holdSprite(held, "t1", null), null); // never had one: the icon shows
  assert.equal(holdSprite(held, "t1", "A"), "A");
  assert.equal(holdSprite(held, "t1", null), "A"); // rerolled, B still loading
  assert.equal(holdSprite(held, "t1", "B"), "B");
  assert.equal(holdSprite(held, "t2", null), null);
});

test("facing row: front unless actually moving", () => {
  assert.equal(facingRow(8, "working", true, "right"), 2);
  assert.equal(facingRow(8, "working", true, "left"), 6);
  assert.equal(facingRow(8, "working", false, "left"), 0);
  assert.equal(facingRow(8, "waiting", false, "right"), 0);
  assert.equal(facingRow(8, "sleep", true, "right"), 0);
  assert.equal(facingRow(1, "working", true, "left"), 0);
  const ch = { walking: true, start: 1000, dur: 500 };
  assert.equal(isMoving("working", ch, 1499), true);
  assert.equal(isMoving("working", ch, 1500), false);
  assert.equal(isMoving("working", { ...ch, walking: false }, 1100), false);
  assert.equal(isMoving("waiting", ch, 1100), false);
});

test("hpOf: full while working, drains while a person is awaited, empty when failed or asleep", () => {
  const m = 60000;
  assert.equal(hpOf("working", 99 * m), 6);
  assert.equal(hpOf("blocked", 0), 6);
  assert.equal(hpOf("blocked", 2 * m - 1), 6);
  assert.equal(hpOf("blocked", 2 * m), 5);
  assert.equal(hpOf("blocked", 12 * m), 0);
  assert.equal(hpOf("blocked", 60 * m), 0);
  assert.equal(hpOf("done", 5 * m), 5);
  assert.equal(hpOf("done", 30 * m), 0);
  assert.equal(hpOf("waiting", 5 * m), 5);
  assert.equal(hpOf("waiting", 29 * m), 1);
  assert.equal(hpOf("failed", 0), 0);
  assert.equal(hpOf("sleep", 0), 0);
});

test("waitedLabel: minutes only for draining moods, from one minute on", () => {
  assert.equal(waitedLabel("blocked", 59999), null);
  assert.equal(waitedLabel("blocked", 6 * 60000 + 5), "6분째");
  assert.equal(waitedLabel("done", 60000), "1분째");
  assert.equal(waitedLabel("waiting", 25 * 60000), "25분째");
  assert.equal(waitedLabel("working", 10 * 60000), null);
  assert.equal(waitedLabel("failed", 10 * 60000), null);
  assert.equal(waitedLabel("sleep", 40 * 60000), null);
});

test("acts: done hops, failed is hurt, blocked charges, repeating while a person is awaited", () => {
  assert.deepEqual(ACT_ANIM, { done: "Hop", failed: "Hurt", blocked: "Charge" });
  for (const m of ["done", "failed", "blocked"]) assert.equal(repeatsAct(m), true);
  for (const m of ["working", "waiting", "sleep", undefined, "toString"]) assert.equal(repeatsAct(m), false);
});

test("actFrame: 100 ms frames for ACT_MS, then still until the next play every ACT_REPEAT_MS", () => {
  assert.equal(ACT_MS, 1200);
  assert.equal(ACT_REPEAT_MS, 4000);
  assert.equal(actFrame(1000, 4, 1000), 0);
  assert.equal(actFrame(1000, 4, 1099), 0);
  assert.equal(actFrame(1000, 4, 1100), 1);
  assert.equal(actFrame(1000, 4, 1450), 0);
  assert.equal(actFrame(1000, 4, 2199), 3);
  assert.equal(actFrame(1000, 4, 2200), null);
  assert.equal(actFrame(1000, 4, 4999), null);
  assert.equal(actFrame(1000, 4, 5000), 0);
  assert.equal(actFrame(1000, 4, 5100), 1);
  assert.equal(actFrame(1000, 4, 999), null);
  assert.equal(actFrame(1000, 1, 1500), 0);
});

test("actWait: 0 while playing, else the time to the next play", () => {
  assert.equal(actWait(1000, 1000), 0);
  assert.equal(actWait(1000, 2199), 0);
  assert.equal(actWait(1000, 2200), 2800);
  assert.equal(actWait(1000, 4999), 1);
  assert.equal(actWait(1000, 5000), 0);
  assert.equal(actWait(1000, 500), 500);
});
