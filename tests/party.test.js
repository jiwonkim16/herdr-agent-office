import test from "node:test";
import assert from "node:assert/strict";
import { FIRST_TYPE } from "../mods/agent-office/types.js";
import { partyRows, speakerOf, dialogueLine, dialogueParts, typePlan, isRail, menuRows, spaceMarks, markOf, clipLines, moodColor, ARENAS, arenaFor, arenaRoom, onPlatform } from "../mods/agent-office/party-logic.js";

const ag = (address, extra = {}) => ({ address, app: "claude-code", ...extra });
const live = (address, parent) => ({ address, parent, state: "live" });

test("partyRows: children follow their parent at depth 1", () => {
  const rows = partyRows([ag("A"), ag("B"), ag("C")], [live("B", "A"), live("C", "B")]);
  assert.deepEqual(rows.map((r) => [r.address, r.depth]), [["A", 0], ["B", 1], ["C", 1]]);
});
test("partyRows: orphan child is depth 0", () => {
  const rows = partyRows([ag("B")], [live("B", "A")]);
  assert.deepEqual(rows, [{ address: "B", depth: 0, pokemon: true }]);
});
test("partyRows: dead child is skipped", () => {
  const rows = partyRows([ag("A"), ag("B")], [{ address: "B", parent: "A", state: "dead" }]);
  assert.deepEqual(rows.map((r) => r.depth), [0, 0]);
});
test("partyRows: order follows agents()", () => {
  const rows = partyRows([ag("X"), ag("A"), ag("B", { app: "pi" }), ag("Y")], [live("B", "A")]);
  assert.deepEqual(rows.map((r) => r.address), ["X", "A", "B", "Y"]);
  assert.equal(rows[2].pokemon, false);
});

test("speakerOf: focused wins", () => {
  assert.equal(speakerOf([ag("A", { seq: 9 }), ag("B", { seq: 1, focused: true })]), "B");
});
test("speakerOf: newest seq when none focused", () => {
  assert.equal(speakerOf([ag("A", { seq: 2 }), ag("B", { seq: 7 }), ag("C", { seq: 3 })]), "B");
});
test("speakerOf: null when empty", () => assert.equal(speakerOf([]), null));

test("dialogueLine: each mood", () => {
  const a = { space_name: "jptour", title: "⠋ DB 확인" };
  assert.equal(dialogueLine(a, "blocked"), "jptour: 확인이 필요해요! — DB 확인");
  assert.equal(dialogueLine(a, "failed"), "jptour: 문제가 생겼어요 — DB 확인");
  assert.equal(dialogueLine(a, "done"), "jptour: 다 했어요 — DB 확인");
  assert.equal(dialogueLine(a, "sleep"), "jptour: zZ…");
  assert.equal(dialogueLine(a, "waiting"), "jptour: 다음 지시를 기다려요 — DB 확인");
  assert.equal(dialogueLine(a, "working"), "jptour: DB 확인");
});

test("typePlan: bounded for long text", () => {
  for (const n of [200, 1000, 5000]) {
    const { steps, stepMs, perStep } = typePlan("x".repeat(n));
    assert.ok(steps * stepMs <= 1000 && stepMs >= 30 && steps * perStep >= n, `n=${n}`);
  }
});
test("typePlan: short text, one char per step", () => assert.deepEqual(typePlan("abcd"), { steps: 4, stepMs: 250, perStep: 1 }));
test("typePlan: empty", () => assert.deepEqual(typePlan(""), { steps: 0, stepMs: 0, perStep: 0 }));
test("typePlan: Korean counts code points", () => {
  assert.equal(typePlan("확인이 필요해요").steps, 8);
  assert.equal(typePlan("😀😀").steps, 2);
});

test("dialogueLine: empty title and missing space name", () => {
  const a = { space_name: "jptour", title: "  " };
  assert.equal(dialogueLine(a, "working"), "jptour: 작업 중");
  assert.equal(dialogueLine(a, "blocked"), "jptour: 확인이 필요해요!");
  assert.equal(dialogueLine(a, "done"), "jptour: 다 했어요");
  assert.equal(dialogueLine(a, "waiting"), "jptour: 다음 지시를 기다려요");
  assert.equal(dialogueLine({ title: "DB" }, "working"), "DB");
});
test("speakerOf: agent without seq loses", () => {
  assert.equal(speakerOf([ag("A"), ag("B", { seq: 1 })]), "B");
  assert.equal(speakerOf([ag("A", { seq: 1 }), ag("B")]), "A");
});
test("partyRows: parent cycle gives depth 0", () => {
  const rows = partyRows([ag("A"), ag("B"), ag("S")], [live("A", "B"), live("B", "A"), live("S", "S")]);
  assert.deepEqual(rows.map((r) => [r.address, r.depth]), [["A", 0], ["B", 0], ["S", 0]]);
});

test("isRail: 119 true / 120 false", () => {
  assert.equal(isRail(119), true);
  assert.equal(isRail(120), false);
});
test("menuRows: marks current", () => {
  assert.deepEqual(menuRows([{ id: "1", name: "a", x: 1 }, { id: "2", name: "b" }], "2"), [
    { id: "1", name: "a", current: false },
    { id: "2", name: "b", current: true },
  ]);
});

test("clipLines: short text kept, long text cut with …", () => {
  assert.equal(clipLines("abc", 100), "abc");
  const cut = clipLines("가".repeat(40), 100);
  assert.ok(cut.endsWith("…") && cut.length < 40);
});

test("dialogueParts: speaker apart from the line", () => {
  const a = { space_name: "jptour", title: "⠋ DB 확인" };
  assert.deepEqual(dialogueParts(a, "blocked"), { speaker: "jptour", text: "확인이 필요해요! — DB 확인" });
  assert.deepEqual(dialogueParts(a, "sleep"), { speaker: "jptour", text: "zZ…" });
  assert.deepEqual(dialogueParts({ title: "DB" }, "working"), { speaker: "", text: "DB" });
});
test("spaceMarks: the most urgent mood per space, empty spaces absent", () => {
  const order = ["sleep", "done", "waiting", "working", "failed", "blocked"];
  // Each step adds a more urgent agent to space 1; the winner follows the order.
  order.reduce((agents, mood, i) => {
    const next = [...agents, { address: `a${i}`, space: "1" }];
    const moods = Object.fromEntries(next.map((a, j) => [a.address, order[j]]));
    assert.deepEqual(spaceMarks(next, moods), { 1: mood });
    return next;
  }, []);
  assert.deepEqual(spaceMarks([], {}), {});
});
test("spaceMarks: shared mood wins, else the status decides", () => {
  const list = [
    { address: "a", space: "1", status: "idle" },
    { address: "b", space: "2", status: "working" },
    { address: "c", space: "3", status: "blocked" },
    { address: "d", space: "4", status: "done" },
  ];
  assert.deepEqual(spaceMarks(list, { a: "sleep" }), { 1: "sleep", 2: "working", 3: "blocked", 4: "done" });
  assert.deepEqual(spaceMarks(list)[1], "waiting");
});
test("markOf: glyph and moodColor; working has none", () => {
  const t = { ansi1: "red", ansi2: "green", ansi3: "gold", ansi6: "cyan", ansi8: "grey" };
  assert.deepEqual(["blocked", "failed", "done", "waiting", "sleep", "working"].map((m) => markOf(t, m)), [["!", "gold"], ["✗", "red"], ["✓", "green"], ["…", "cyan"], ["zZ", "grey"], null]);
});
test("clipLines: charPx follows the font size", () => {
  assert.equal(clipLines("가나다라마", 56, 1, 14), "가나다…");
  assert.equal(clipLines("가나다", 56, 1, 14), "가나다");
});

const PLACES = new Set(Object.values(ARENAS).flat());

test("types: 151 first types, every one has an arena", () => {
  assert.equal(PLACES.size, 23);
  assert.equal(FIRST_TYPE.length, 151);
  for (const [i, type] of FIRST_TYPE.entries()) assert.ok(ARENAS[type], `#${i + 1} ${type}`);
  assert.deepEqual([FIRST_TYPE[0], FIRST_TYPE[24], FIRST_TYPE[93], FIRST_TYPE[150]], ["grass", "electric", "ghost", "psychic"]);
});

test("arenaFor: type's place, fixed per key, plains when unknown", () => {
  assert.equal(arenaFor(4, "p1"), "volcano");
  assert.equal(arenaFor(25, "x"), "power_plant");
  for (const dex of [0, 152, NaN, undefined]) assert.equal(arenaFor(dex, "p1"), "plains");
  for (let dex = 1; dex <= 151; dex++) assert.ok(ARENAS[FIRST_TYPE[dex - 1]].includes(arenaFor(dex, "k")));
  const keys = Array.from({ length: 20 }, (_, i) => `pane-${i}`);
  assert.deepEqual(keys.map((k) => arenaFor(1, k)), keys.map((k) => arenaFor(1, k)));
  assert.deepEqual(new Set(keys.map((k) => arenaFor(1, k))), new Set(["grass", "forest"]));
});

test("arenaRoom: background covers the room, platform sits bottom-centre inside it", () => {
  const { bg, plat, band } = arenaRoom(104, 62, 0.625);
  assert.deepEqual(bg, { left: -3, top: 0, w: 110, h: 62 });
  assert.ok(bg.left <= 0 && bg.left + bg.w >= 104 && bg.h >= 62);
  assert.ok(plat.left >= 0 && plat.left + plat.w <= 104 && plat.top + plat.h <= 62 + 1, JSON.stringify(plat));
  assert.ok(band.y1 < 62 && band.y0 > 40 && Math.abs((band.x0 + band.x1) / 2 - 52) < 0.01, JSON.stringify(band));
});

test("onPlatform: overlap, else the room bound nearest the platform", () => {
  const band = { x0: 22, x1: 82, y0: 46, y1: 56 };
  assert.deepEqual(onPlatform({ x0: 16, x1: 88, y0: 40, y1: 62 }, band), { x0: 22, x1: 82, y0: 46, y1: 56 });
  assert.deepEqual(onPlatform({ x0: 31, x1: 73, y0: 58, y1: 62 }, band), { x0: 31, x1: 73, y0: 58, y1: 58 });
  assert.deepEqual(onPlatform({ x0: 0, x1: 10, y0: 0, y1: 30 }, band), { x0: 10, x1: 10, y0: 30, y1: 30 });
});

test("moodColor: working purple, done green, the rest from the theme", () => {
  const t = { ansi1: "red", ansi2: "green", ansi3: "gold", ansi6: "cyan", ansi8: "grey" };
  assert.deepEqual(["working", "waiting", "done", "blocked", "failed", "sleep"].map((m) => moodColor(t, m)), ["#9d8cff", "cyan", "green", "gold", "red", "grey"]);
});
