import test from "node:test";
import assert from "node:assert/strict";
import { isOfficeAgent, nextIdleSince, moodOf, shouldRunFrames, officeShown, cleanTitle, bubbleText, labelOf, padDex, parseAnimData, resolveAnim, parseSipsSize, scaleFor, sheetRow, facingRow, isMoving, frameCount, cropOffset, faceLayout, failedFromTail, hashString, assignPokemon, prunePicks, clampToFloor, randomTarget, walkDuration, positionAt, facing, planCells, assignCells, labelFor, bubbleFits, reach, cellFloor, bubbleBox, TAG_H, BUBBLE_H, MARK, nextFailCheck, keepFailure, pickPokemon, rerollPokemon, visibleRows, downloadsToStart, holdSprite } from "../mods/agent-office/logic.js";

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
test("office shown", () => {
  const tree = (sidebar, office = {}) => ({ id: "root", children: [{ id: "sidebar", size: { px: 268 }, ...sidebar, children: [{ id: "office", ...office }] }] });
  assert.equal(officeShown(tree({})), true);
  assert.equal(officeShown(tree({ hidden: true })), false);
  assert.equal(officeShown(tree({ size: { px: 76 } })), false);
  assert.equal(officeShown(tree({}, { hidden: true })), false);
  assert.equal(officeShown(null), true);
});
test("title cleaning and bubble text", () => {
  assert.equal(cleanTitle("✳ 주간 회의록 정리·요약 초안 작성"), "주간 회의록 정리·요약 초안 작성");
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
const inside = (r, o) => r.x >= o.x && r.y >= o.y && r.x + r.w <= o.x + o.w && r.y + r.h <= o.y + o.h;
const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const sprite = { w: 32, h: 40 };
test("cells: inside the floor, never overlapping, one per character", () => {
  for (const [W, H] of [[160, 189], [268, 189], [420, 189], [268, 400]]) {
    const area = { x: 4, y: 4, w: W - 8, h: H - 8 };
    for (let n = 1; n <= 12; n++) {
      const cells = planCells(n, area, sprite);
      assert.ok(cells.length >= n, `${W}x${H} n=${n}`);
      cells.forEach((c, i) => {
        assert.ok(inside(c, area) && c.w > 0 && c.h > 0, `${W}x${H} n=${n} ${JSON.stringify(c)}`);
        for (const d of cells.slice(i + 1)) assert.ok(!meets(c, d), `${W}x${H} n=${n}`);
      });
    }
  }
});
test("cells: grids that hold bubble + tag come first, then tag, then sprite + mark alone", () => {
  // 268×189 room: 4 agents 2×2; 5 go 3×2 (tags cut) rather than 2×3 (60px rows, no room for the 76px box)
  const area = { x: 4, y: 4, w: 260, h: 181 };
  assert.deepEqual(planCells(4, area, sprite)[3], { x: 134, y: 95, w: 130, h: 90 });
  assert.deepEqual(planCells(5, area, sprite)[0], { x: 4, y: 4, w: 87, h: 91 });
  // 150×150: 1×2 (150×75) is roomier but too short for the bubble; 2×1 (75×150) holds everything
  assert.equal(planCells(2, { x: 0, y: 0, w: 150, h: 150 }, sprite)[1].x, 75);
  // 282×120: 3×2 (94×60) is roomier but too short for the tag; 6×1 (47×120) holds a 40px tag and the bubble
  assert.equal(planCells(6, { x: 0, y: 0, w: 282, h: 120 }, sprite)[5].y, 0);
  // 180×70: 2×2 (90×35) is roomier but too short for the sprite; 4×1 (45×70) holds sprite + mark (tag too narrow)
  assert.equal(planCells(4, { x: 0, y: 0, w: 180, h: 70 }, sprite)[3].y, 0);
});
// Wiring planCells → labelFor → bubbleFits → reach on the cells it really makes: everything shown fits its cell.
// Left out on purpose: a cell narrower or shorter than sprite + mark alone, where the character stands in the middle
// and overlaps; that only happens when no grid at all has cells that big (checked here too).
test("cells: what each real cell shows fits inside it", () => {
  for (const W of [160, 268, 420])
    for (const sp of [{ w: 32, h: 40 }, { w: 40, h: 56 }, { w: 48, h: 56 }, { w: 44, h: 44 }]) {
      const area = { x: 4, y: 4, w: W - 8, h: 181 };
      const bare = reach(sp, 0, false);
      for (let n = 1; n <= 14; n++) {
        const msg = `${W} ${sp.w}x${sp.h} n=${n}`;
        for (const cell of planCells(n, area, sp)) {
          if (cell.w < bare.l + bare.r || cell.h < bare.u + bare.d) {
            for (let cols = 1; cols <= n; cols++) {
              const ok = Math.floor(area.w / cols) >= bare.l + bare.r && Math.floor(area.h / Math.ceil(n / cols)) >= bare.u + bare.d;
              assert.ok(!ok, `${msg}: ${cols} columns would have held the sprite`);
            }
            continue;
          }
          const tag = labelFor(cell, sp);
          const r = reach(sp, tag, bubbleFits(cell, sp.h, tag));
          assert.ok(r.l + r.r <= cell.w && r.u + r.d <= cell.h, `${msg} ${JSON.stringify(cell)} tag=${tag}`);
        }
      }
    }
});
test("cells: feet keep sprite, mark, tag and bubble in the cell", () => {
  const cell = { x: 134, y: 95, w: 130, h: 90 };
  const tagW = labelFor(cell, sprite);
  const r = reach(sprite, tagW, bubbleFits(cell, 40, tagW));
  assert.deepEqual(r, { l: 52, r: 52, u: 40 + BUBBLE_H + 2, d: TAG_H });
  const f = cellFloor(cell, r);
  for (const x of [f.x0, f.x1]) for (const y of [f.y0, f.y1]) assert.ok(inside({ x: x - r.l, y: y - r.u, w: r.l + r.r, h: r.u + r.d }, cell));
  // a random walk target and every point on the way stay in the floor
  const t = randomTarget({ x: f.x0, y: f.y0 }, f, () => 0.99);
  assert.ok(t.x >= f.x0 && t.x <= f.x1 && t.y >= f.y0 && t.y <= f.y1);
  // no tag (narrow cell): the mark sticks out right of the sprite, and that side is counted
  const m = reach({ w: 28, h: 30 }, 0, false);
  assert.deepEqual(m, { l: 14, r: 14 + MARK.w - MARK.overlap, u: 30 + MARK.h - MARK.overlap, d: 0 });
  const narrow = { x: 0, y: 0, w: 39, h: 60 };
  const nf = cellFloor(narrow, m);
  assert.ok(nf.x0 - m.l >= 0 && nf.x1 + m.r <= 39 && nf.y0 - m.u >= 0);
  // too small: a single point in the middle, never an inverted range
  const s = cellFloor({ x: 0, y: 0, w: 20, h: 30 }, { l: 20, r: 20, u: 40, d: 16 });
  assert.deepEqual([s.x0, s.y0], [s.x1, s.y1]);
  assert.equal(s.x0, 10);
});
test("cells: tag width and bubble room", () => {
  assert.equal(labelFor({ w: 130, h: 90 }, sprite), 104);
  assert.equal(labelFor({ w: 86, h: 90 }, sprite), 86);
  // the mark sticks out 11px right of the sprite: a 65px cell leaves 2·65 − 48 − 22 = 60 for a tag beside a 48px sprite
  assert.equal(labelFor({ w: 65, h: 90 }, { w: 48, h: 56 }), 60);
  assert.equal(labelFor({ w: 50, h: 90 }, sprite), 46);
  assert.equal(labelFor({ w: 45, h: 90 }, sprite), 0); // 36 < 40
  assert.equal(labelFor({ w: 86, h: 64 }, sprite), 0); // 9 (mark) + 40 + 16 = 65
  assert.equal(bubbleFits({ w: 86, h: 76 }, 40, 86), true); // 20 + 40 + 16
  assert.equal(bubbleFits({ w: 86, h: 75 }, 40, 86), false);
  assert.equal(bubbleFits({ w: 86, h: 60 }, 40, 0), true); // no tag shown: 20 + 40
  assert.equal(bubbleFits({ w: 39, h: 200 }, 40, 0), false);
});
test("cells: assignment is stable", () => {
  const a = assignCells(["t1", "t2", "t3"], {}, 4);
  assert.deepEqual(a, { t1: 0, t2: 1, t3: 2 });
  // t2 leaves, t4 arrives: t1 and t3 keep their cells, t4 takes the free one
  assert.deepEqual(assignCells(["t1", "t3", "t4"], a, 4), { t1: 0, t3: 2, t4: 1 });
  // fewer cells: only those whose cell is gone move
  assert.deepEqual(assignCells(["t1", "t3"], { t1: 0, t3: 2 }, 2), { t1: 0, t3: 1 });
  // a clash in the saved map never doubles up
  assert.deepEqual(assignCells(["t1", "t2"], { t1: 0, t2: 0 }, 2), { t1: 0, t2: 1 });
});
test("bubble box stays in its cell", () => {
  const cell = { x: 134, y: 95, w: 130, h: 90 };
  assert.deepEqual(bubbleBox("ab", 200, cell), { x: 188, w: 25 });
  const long = bubbleBox("주간 회의록 정리·요약 초안 작성과 검토 요청", 150, cell);
  assert.deepEqual(long, { x: 136, w: 126 });
  for (const x of [0, 140, 260, 999]) {
    const b = bubbleBox("Refactor auth", x, cell);
    assert.ok(b.x >= cell.x && b.x + b.w <= cell.x + cell.w, `x=${x}`);
  }
  const tiny = bubbleBox("Refactor auth", 20, { x: 0, y: 0, w: 40, h: 90 });
  assert.deepEqual(tiny, { x: 2, w: 36 });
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
