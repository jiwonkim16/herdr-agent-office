import test from "node:test";
import assert from "node:assert/strict";
import { partyRows, speakerOf, dialogueLine, typePlan, isRail, menuRows } from "../mods/agent-office/party-logic.js";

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

test("typePlan: within 1000ms", () => {
  const { steps, stepMs } = typePlan("x".repeat(200));
  assert.equal(steps, 200);
  assert.ok(steps * stepMs <= 1000 && stepMs >= 1);
});
test("typePlan: short text keeps min step", () => assert.deepEqual(typePlan("abcd"), { steps: 4, stepMs: 30 }));
test("typePlan: empty", () => assert.deepEqual(typePlan(""), { steps: 0, stepMs: 0 }));
test("typePlan: Korean counts code points", () => {
  assert.equal(typePlan("확인이 필요해요").steps, 8);
  assert.equal(typePlan("😀😀").steps, 2);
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
