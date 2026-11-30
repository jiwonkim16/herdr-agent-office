// The Picker popup: one agent's Pokémon chosen from a face grid (right-click on a party slot). No timers: it redraws on scroll and data only.
import { div } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { agents, props, theme, shared, setShared, closeOverlay, checking } from "herdr";
import { isOfficeAgent, assignPokemon, pickPokemon, rerollPokemon, visibleRows, downloadsToStart, DEX_COUNT } from "./logic.js";
import { PICK } from "./party-logic.js";
import { Tracker } from "./tracker.js";
import { face } from "./party.js";

const { cols: COLS, cell: CELL, gap: GAP, pad: PAD, bar: BAR, head: HEAD_H, visible: VISIBLE } = PICK;
const ROWS = Math.ceil(DEX_COUNT / COLS);
const ROW_H = CELL + GAP;
// Sprite downloads running at once from the picker; a finished one redraws, which starts the next from the rows on screen then.
const CAP = 4;
const SELECTED = "#ffe08a";
const DIM = 0.4;
const REROLL = "무작위로 다시 뽑기";

const dex = (n) => `#${String(n).padStart(3, "0")}`;

export default class Picker {
  init() {
    this.tracker = new Tracker();
    this.scroll = ScrollHandle.new();
  }

  close() {
    this.scroll.release();
  }

  save(id) {
    const { pane, overlay } = props();
    if (checking()) return;
    if (id != null) {
      const sh = shared("agent-office") ?? {};
      setShared("agent-office", { ...sh, panes: pickPokemon(sh.panes ?? {}, pane, id) });
    }
    closeOverlay(overlay);
  }

  render(cx) {
    const t0 = theme();
    const t = { ...t0, chip: /^#[0-9a-f]{8}$/i.test(t0.chrome) ? t0.chrome.slice(0, 7) : t0.chrome };
    const { pane, address } = props();
    const now = Date.now();
    // Not tracker.assign: it drops failed sprites no agent uses, which would retry grid sprites on every redraw. The party saves new picks.
    const saved = shared("agent-office")?.panes ?? {};
    const { ids } = assignPokemon(agents().filter(isOfficeAgent), saved);
    // The agent may have left meanwhile: its saved pick still names the current one.
    const current = ids[address] ?? saved[pane];
    const used = new Set(Object.entries(ids).filter(([k]) => k !== address).map(([, n]) => n));

    // Offset from the last layout; a wheel redraw may be a step behind, the margin row absorbs it.
    const view = this.scroll.viewport_size().height || VISIBLE * ROW_H;
    const [first, last] = visibleRows(this.scroll.offset().y, view, ROW_H, ROWS);
    for (const n of downloadsToStart(first, last, COLS, DEX_COUNT, this.tracker.loading(), CAP, (n) => this.tracker.canLoad(n, now)))
      this.tracker.ensureSprite(n, now, cx);

    const cell = (n, row) => {
      const meta = row >= first && row <= last ? this.tracker.spriteOf(n) : null;
      return h_flex()
        .id(`pick-${n}`)
        .size(CELL)
        .flex_none()
        .items_center()
        .justify_center()
        .rounded(3)
        .border(1)
        .border_color(n === current ? SELECTED : t.ansi8)
        .when(used.has(n) && n !== current, (el) => el.opacity(DIM))
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .tooltip(dex(n))
        .on_click(() => this.save(n))
        .child(meta ? face(meta, CELL - 4, Infinity, "waiting") : div().text_size(10).text_color(t.dim).child(String(n)));
    };
    const rows = Array.from({ length: ROWS }, (_, r) =>
      h_flex()
        .gap(GAP)
        .flex_none()
        .children(Array.from({ length: Math.min(COLS, DEX_COUNT - r * COLS) }, (_, c) => cell(r * COLS + c + 1, r))),
    );

    return v_flex()
      .id("picker-root")
      .size_full()
      .min_h(0)
      .bg(t.chip)
      .child(
        h_flex()
          .h(HEAD_H)
          .flex_none()
          .px(PAD)
          .items_center()
          .justify_between()
          .child(div().text_size(13).font_bold().text_color(SELECTED).child(current ? dex(current) : "#---"))
          .child(
            div()
              .id("picker-reroll")
              .px(6)
              .py(2)
              .rounded(3)
              .border(1)
              .border_color(t.ansi8)
              .text_size(11.5)
              .text_color(t.foreground)
              .cursor_pointer()
              .hover((s) => s.bg(t.hover))
              .on_click(() => {
                const n = rerollPokemon(current, used, Math.random);
                if (n != null) this.save(n);
              })
              .child(REROLL),
          ),
      )
      .child(
        v_flex()
          .id("picker-grid")
          // A fixed height: the popup is sized by its content, so flex_1 would collapse to nothing.
          .h(VISIBLE * ROW_H)
          .flex_none()
          .px(PAD)
          .pr(PAD + BAR)
          .pb(PAD)
          .gap(GAP)
          .overflow_y_scrollbar()
          .track_scroll(this.scroll)
          .on_scroll_wheel((_e, cx) => cx.notify())
          .children(rows),
      );
  }
}
