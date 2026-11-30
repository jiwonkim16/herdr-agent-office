// The Dialogue block: an RPG text box — the speaker's face, their name in gold, and what they say,
// typed out one character at a time when the speaker or their mood changes.
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, theme, window, shared, settings } from "herdr";
import { moodOf, isOfficeAgent } from "./logic.js";
import { speakerOf, dialogueParts, typePlan, clipLines } from "./party-logic.js";
import { focusAgent, face, programIcon } from "./party.js";
import { Tracker } from "./tracker.js";

const GOLD = "#e0b44c";
const SELECTED = "#ffe08a";
const MOODS_KEY = "agent-office.moods";
// Block is 72px: root PAD + box border/padding (3) + inner border (1) + PY around a 50px row (16px name + 2 × 17px body).
const PAD = 4;
const INSET = 4;
const PX = 10;
const PY = 3;
const PORTRAIT = 44;
const GAP = 10;
const ARROW = 10;
const BODY_PX = 14;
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
    this.stop();
  }

  // The speaker's face: the party slot's still frame, the program icon for other agents, nothing without a speaker.
  portrait(t, who, cx) {
    const frame = h_flex().size(PORTRAIT).flex_none().items_center().justify_center().rounded(4).border(1).border_color(t.border).bg(t.background);
    if (!who) return frame;
    const ids = this.tracker.assign(agents().filter(isOfficeAgent));
    const id = ids[who.address];
    if (id === undefined) return frame.child(programIcon(t, who, 26));
    this.tracker.ensureSprite(id, Date.now(), cx);
    const meta = this.tracker.spriteOf(id);
    return frame.child(meta ? face(meta, PORTRAIT - 6) : programIcon(t, who, 26));
  }

  render(cx) {
    const t0 = theme();
    const t = { ...t0, chip: /^#[0-9a-f]{8}$/i.test(t0.chrome) ? t0.chrome.slice(0, 7) : t0.chrome };
    const list = agents();
    const who = list.find((a) => a.address === speakerOf(list));
    let speaker = "";
    let text = "";
    let key = "";
    if (who) {
      const mood = (shared(MOODS_KEY) ?? {})[who.address] ?? moodOf({ status: who.status, failed: false, idleSince: Date.now(), now: Date.now() });
      ({ speaker, text } = dialogueParts(who, mood));
      key = `${who.address}|${mood}`;
    }
    this.type(key, text, cx);
    const body = clipLines([...text].slice(0, this.shown).join(""), textWidth(this.width), 2, BODY_PX);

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
                  .child(div().line_height("17px").text_size(BODY_PX).text_color(t.foreground).child(body)),
              )
              .child(v_flex().w(ARROW).h_full().flex_none().justify_end().child(div().text_size(11).text_color(SELECTED).child("▼"))),
          ),
      );
  }
}
