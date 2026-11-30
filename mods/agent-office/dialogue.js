// The Dialogue block: what the speaking agent says, typed out one character at a time when the line changes.
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, theme, window, shared } from "herdr";
import { moodOf } from "./logic.js";
import { speakerOf, dialogueLine, typePlan, clipLines } from "./party-logic.js";
import { focusAgent } from "./party.js";

const SELECTED = "#ffe08a";
const MOODS_KEY = "agent-office.moods";

export default class Dialogue {
  init() {
    this.width = 300;
    this.line = null;
    this.shown = 0;
    this.task = null;
  }

  stop() {
    this.task?.cancel();
    this.task = null;
  }

  // Restart typing only when the line itself changed; hidden window = show it all at once.
  type(line, cx) {
    if (line === this.line) return;
    this.stop();
    this.line = line;
    const total = [...line].length;
    const plan = typePlan(line);
    if (window()?.visible !== true || plan.steps === 0) {
      this.shown = total;
      return;
    }
    this.shown = 0;
    this.task = cx.timer.every(plan.stepMs, (cx) => {
      this.shown = Math.min(total, this.shown + plan.perStep);
      if (this.shown >= total || window()?.visible !== true) {
        this.shown = total;
        this.stop();
      }
      cx.notify();
    });
  }

  close() {
    this.stop();
  }

  render(cx) {
    const t0 = theme();
    const t = { ...t0, chip: /^#[0-9a-f]{8}$/i.test(t0.chrome) ? t0.chrome.slice(0, 7) : t0.chrome };
    const list = agents();
    const who = list.find((a) => a.address === speakerOf(list));
    let text = "";
    if (who) {
      const mood = (shared(MOODS_KEY) ?? {})[who.address] ?? moodOf({ status: who.status, failed: false, idleSince: Date.now(), now: Date.now() });
      text = clipLines(dialogueLine(who, mood), this.width - 48);
    }
    this.type(text, cx);
    const out = [...text].slice(0, this.shown).join("");

    return div()
      .id("dialogue-root")
      .size_full()
      .p(6)
      .bg(t.chrome)
      .on_size_change((size, cx) => {
        if (size.width !== this.width) {
          this.width = size.width;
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
          .border_color(t.ansi8)
          .bg(t.chip)
          .when(Boolean(who), (el) => el.cursor_pointer().on_click(() => focusAgent(who)))
          .child(
            h_flex()
              .size_full()
              .rounded(3)
              .border(1)
              .border_color(t.ansi8)
              .px(12)
              .py(6)
              .gap(8)
              .child(div().flex_1().min_w(0).h_full().overflow_hidden().text_size(13).text_color(t.foreground).child(out))
              .child(v_flex().h_full().flex_none().justify_end().child(div().text_size(11).text_color(SELECTED).child("▼"))),
          ),
      );
  }
}
