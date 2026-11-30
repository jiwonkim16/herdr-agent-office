// The Dialogue block: an RPG text box — the speaker's face, their name in gold, and what they say,
// typed out one character at a time when the speaker or their mood changes. For Claude Code the line comes from
// the speaker's transcript tail (read on speaker/mood change and every 20 s while working or blocked).
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, panes, theme, window, shared, settings, checking } from "herdr";
import { moodOf, isOfficeAgent } from "./logic.js";
import { speakerOf, typePlan, clipLines } from "./party-logic.js";
import { transcriptFacts, dialogueInfo } from "./transcript.js";
import { transcriptTail } from "./claude.js";
import { focusAgent, face, programIcon } from "./party.js";
import { Tracker } from "./tracker.js";

const GOLD = "#e0b44c";
const SELECTED = "#ffe08a";
const MOODS_KEY = "agent-office.moods";
export const PRIVATE_KEY = "agent-office.dialogue.private";
const READ_MS = 20000;
// Block is 72px: root PAD + box border/padding (3) + inner border (1) + PY around a 50px row (16px name + 2 × 17px body).
const PAD = 4;
const INSET = 4;
const PX = 10;
const PY = 3;
const PORTRAIT = 44;
const GAP = 10;
const ARROW = 10;
// The ▼ click area reaches this far left over the text column; the layout width stays ARROW.
const ARROW_HIT = 24;
const BODY_PX = 14;
const INFO_PX = 12;
// Text column width = block width minus everything beside it.
const textWidth = (w) => w - 2 * (PAD + INSET + PX) - PORTRAIT - 2 * GAP - ARROW;

export default class Dialogue {
  init() {
    this.width = 300;
    this.tracker = new Tracker();
    this.key = null;
    this.text = null;
    this.shown = Infinity;
    this.task = null;
    // Transcript facts for one speaker; the raw text is never kept.
    this.paths = new Map();
    this.facts = null; // { address, facts }
    this.inflight = false;
    this.again = null;
    this.readTask = null;
    this.speaker = null;
    this.since = null;
    this.page = 1;
    this.mood = null;
    this.closed = false;
  }

  stop() {
    this.task?.cancel();
    this.task = null;
  }

  // Type only when the speaker or mood changed (key); a new title with the same key shows at once.
  // Hidden window = show it all at once.
  type(key, text, cx) {
    if (key === this.key) {
      if (text !== this.text) {
        this.stop();
        this.text = text;
        this.shown = Infinity;
      }
      return;
    }
    this.stop();
    this.key = key;
    this.text = text;
    const total = [...text].length;
    const plan = typePlan(text);
    if (window()?.visible !== true || plan.steps === 0) {
      this.shown = Infinity;
      return;
    }
    this.shown = 0;
    this.task = cx.timer.every(plan.stepMs, (cx) => {
      this.shown = Math.min(total, this.shown + plan.perStep);
      if (this.shown >= total || window()?.visible !== true) {
        this.shown = Infinity;
        this.stop();
      }
      cx.notify();
    });
  }

  close() {
    this.closed = true;
    this.stop();
    this.readTask?.cancel();
    this.readTask = null;
  }

  // One read at a time; a result for someone who is no longer the speaker is dropped.
  // A change asked for meanwhile reads once more afterwards.
  read(address, cx) {
    if (this.closed) return;
    if (this.inflight) {
      this.again = address;
      return;
    }
    this.inflight = true;
    cx.spawn(async (cx) => {
      const tail = await transcriptTail(address, this.paths);
      this.inflight = false;
      if (this.closed) return;
      // A failed read keeps what the same speaker showed before.
      if (this.speaker === address && (tail !== null || this.facts?.address !== address)) this.facts = { address, facts: tail === null ? null : transcriptFacts(tail) };
      const again = this.again;
      this.again = null;
      if (again && again === this.speaker) this.read(again, cx);
      cx.notify();
    });
  }

  // The 20 s tick runs only while the window shows a working or blocked speaker; it also moves the elapsed time.
  // Never notifies, so render may call it.
  poll(on, cx) {
    if (on === Boolean(this.readTask)) return;
    this.readTask?.cancel();
    this.readTask = on
      ? cx.timer.every(READ_MS, (cx) => {
          // Timers keep running while the window is hidden, and render may not run to stop this one.
          if (window()?.visible !== true || (this.mood !== "working" && this.mood !== "blocked")) return this.poll(false, cx);
          const who = agents().find((a) => a.address === this.speaker);
          if (who?.app === "claude-code") this.read(who.address, cx);
          cx.notify();
        })
      : null;
  }

  // The speaker's face: the party slot's still frame, the program icon for other agents, nothing without a speaker.
  portrait(t, who, cx) {
    const frame = h_flex().size(PORTRAIT).flex_none().items_center().justify_center().rounded(4).border(1).border_color(t.border).bg(t.background);
    if (!who) return frame;
    const list = agents().filter(isOfficeAgent);
    // Only for dropping held sprites of agents that left (nothing else here reads what track keeps).
    this.tracker.track(list, Date.now());
    const ids = this.tracker.assign(list);
    const id = ids[who.address];
    if (id === undefined) return frame.child(programIcon(t, who, 26));
    const meta = this.tracker.metaOf(who.address, id, Date.now(), cx);
    return frame.child(meta ? face(meta, PORTRAIT - 6, Infinity, "waiting") : programIcon(t, who, 26));
  }

  render(cx) {
    const t0 = theme();
    const t = { ...t0, chip: /^#[0-9a-f]{8}$/i.test(t0.chrome) ? t0.chrome.slice(0, 7) : t0.chrome };
    const list = agents();
    const who = list.find((a) => a.address === speakerOf(list));
    const now = Date.now();
    let info = { speaker: "", line1: "", line2: "", page2: "" };
    let key = "";
    let mood = null;
    if (who) {
      mood = (shared(MOODS_KEY) ?? {})[who.address] ?? moodOf({ status: who.status, failed: false, idleSince: now, now });
      key = `${who.address}|${mood}`;
      if (who.address !== this.speaker) {
        this.speaker = who.address;
        this.page = 1;
      }
      if (key !== this.key) {
        this.since = now;
        if (who.app === "claude-code" && !checking()) this.read(who.address, cx);
      }
      const facts = this.facts?.address === who.address ? this.facts.facts : null;
      const branch = panes().find((p) => p.pane === who.pane)?.branch ?? null;
      info = dialogueInfo(who, mood, facts, { private: shared(PRIVATE_KEY) === true, now, since: this.since, branch });
    } else this.speaker = null;
    this.mood = mood;
    if (!checking()) this.poll(window()?.visible === true && (mood === "working" || mood === "blocked"), cx);
    const { speaker } = info;
    const text = this.page === 2 ? info.page2 : info.line1;
    const small = this.page === 1 ? info.line2 : "";
    this.type(key, text, cx);
    const body = clipLines([...text].slice(0, this.shown).join(""), textWidth(this.width), small ? 1 : 2, BODY_PX);

    return div()
      .id("dialogue-root")
      .size_full()
      .p(PAD)
      .bg(t.chrome)
      .on_size_change((size, cx) => {
        const w = size.width / (Number(settings().zoom) || 1);
        if (w !== this.width) {
          this.width = w;
          cx.notify();
        }
      })
      .child(
        div()
          .id("dialogue-box")
          .size_full()
          .p(2)
          .rounded(5)
          .border(1)
          .border_color(GOLD)
          .bg(t.chip)
          .when(Boolean(who), (el) => el.cursor_pointer().on_click(() => focusAgent(who)))
          .child(
            h_flex()
              .size_full()
              .rounded(3)
              .border(1)
              .border_color(t.border)
              .px(PX)
              .py(PY)
              .gap(GAP)
              .items_center()
              .child(this.portrait(t, who, cx))
              .child(
                v_flex()
                  .flex_1()
                  .min_w(0)
                  .h_full()
                  .overflow_hidden()
                  .child(div().h(16).flex_none().line_height("16px").truncate().text_size(13).font_bold().text_color(GOLD).child(speaker))
                  .child(div().line_height("17px").text_size(BODY_PX).text_color(t.foreground).child(body))
                  .when(Boolean(small), (el) => el.child(div().h(17).flex_none().line_height("17px").truncate().text_size(INFO_PX).text_color(t.muted).child(small))),
              )
              // ▼ flips page 1 ↔ 2 and keeps the click from reaching the box (which focuses the agent).
              .child(
                v_flex()
                  .id("dialogue-page")
                  .w(ARROW_HIT)
                  .ml(ARROW - ARROW_HIT)
                  .h_full()
                  .flex_none()
                  .justify_end()
                  .items_end()
                  .when(Boolean(who), (el) =>
                    el.on_click((_, cx) => {
                      cx.stop_propagation();
                      this.page = this.page === 1 ? 2 : 1;
                      cx.notify();
                    }),
                  )
                  .child(div().text_size(11).text_color(SELECTED).child("▼")),
              ),
          ),
      );
  }
}
