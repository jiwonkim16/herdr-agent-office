import test from "node:test";
import assert from "node:assert/strict";
import { partyRows, speakerOf, dialogueLine, dialogueParts, typePlan, isRail, menuRows, spaceMarks, clipLines } from "../mods/agent-office/party-logic.js";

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
test("spaceMarks: blocked beats working, idle spaces absent", () => {
  const list = [
    { space: "1", status: "working" },
    { space: "1", status: "blocked" },
    { space: "2", status: "working" },
    { space: "2", status: "done" },
    { space: "3", status: "idle" },
  ];
  assert.deepEqual(spaceMarks(list), { 1: "blocked", 2: "working" });
});
test("clipLines: charPx follows the font size", () => {
  assert.equal(clipLines("가나다라마", 56, 1, 14), "가나다…");
  assert.equal(clipLines("가나다", 56, 1, 14), "가나다");
});
