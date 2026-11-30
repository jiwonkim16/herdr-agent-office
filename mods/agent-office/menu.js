// The Menu block: spaces as a double-bordered RPG-style list (click = go, right-click = space menu, + = new space).
import { div } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { spaces, agents, run, openOverlay, theme, shared, settings } from "herdr";
import { menuRows, spaceMarks, isRail, moodColor } from "./party-logic.js";

// Layout menu px 150 = root p4 × 2 + box border/padding 3 × 2 + inner border 1 × 2 + HEADER_H + 5 × ROW_H.
const HEADER_H = 24;
const ROW_H = 22;
const GOLD = "#e0b44c";
const SELECTED = "#ffe08a";
// The default spaces mod's palette for the color names in shared("space.colors").
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

export default class Menu {
  init() {
    this.width = undefined;
    this.scroll = ScrollHandle.new();
    this.revealed = undefined;
  }

  render(cx) {
    const t0 = theme();
    const t = { ...t0, chip: /^#[0-9a-f]{8}$/i.test(t0.chrome) ? t0.chrome.slice(0, 7) : t0.chrome };
    const sp = spaces();
    const rows = menuRows(sp, sp.find((s) => s.active)?.id);
    const rail = this.width !== undefined && isRail(this.width);
    const colors = shared("space.colors") ?? {};
    const marks = spaceMarks(agents());
    const fill = (id) => {
      const c = colors[id] ?? "ansi6";
      return c.startsWith("#") ? c : MARK[c] ?? t[c];
    };
    const at = rows.findIndex((r) => r.current);
    if (rows[at]?.id !== this.revealed) {
      this.revealed = rows[at]?.id;
      if (at >= 0) this.scroll.scroll_to_item(at);
    }

    const root = v_flex().id("menu-root").size_full().min_h(0).p(4).bg(t.chrome).on_size_change((size, cx) => {
      const width = size.width / (Number(settings().zoom) || 1);
      if (width !== this.width) {
        this.width = width;
        cx.notify();
      }
    });
    if (rail) {
      const cur = rows[at];
      return root.child(
        div().id("menu-rail").flex().items_center().justify_center().size_full().text_size(14).text_color(SELECTED).tooltip(cur?.name ?? "").child([...(cur?.name ?? "")][0] ?? ""),
      );
    }
    const box = (kids) =>
      v_flex().size_full().min_h(0).p(2).rounded(5).border(1).border_color(t.ansi8).bg(t.chip).child(
        v_flex().size_full().min_h(0).rounded(3).border(1).border_color(t.ansi8).children(kids),
      );
    return root.child(
      box([
        h_flex()
          .h(HEADER_H)
          .flex_none()
          .pl(8)
          .pr(2)
          .items_center()
          .justify_between()
          .child(div().text_size(13).font_bold().text_color(GOLD).child("MENU"))
          .child(
            h_flex()
              .id("menu-new")
              .size(24)
              .items_center()
              .justify_center()
              .rounded(3)
              .text_size(16)
              .text_color(t.muted)
              .cursor_pointer()
              .hover((s) => s.text_color(t.foreground).bg(t.hover))
              .on_click(() => run("space.new"))
              .child("+"),
          ),
        v_flex()
          .id("menu-list")
          .flex_1()
          .min_h(0)
          .px(4)
          .overflow_y_scrollbar()
          .track_scroll(this.scroll)
          .children(
            rows.map((r) =>
              h_flex()
                .id(`menu-${r.id}`)
                .h(ROW_H)
                .flex_none()
                .gap(4)
                .px(4)
                .items_center()
                .rounded(3)
                .cursor_pointer()
                .hover((s) => s.bg(t.hover))
                .on_click(() => run("space.select", { id: r.id }))
                .on_mouse_down("right", () => openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: r.id } } }))
                .child(div().w(8).flex_none().text_size(10).text_color(SELECTED).child(r.current ? "▶" : ""))
                .child(div().size(6).flex_none().rounded_full().bg(fill(r.id)))
                .child(div().flex_1().min_w(0).truncate().text_size(14).text_color(r.current ? SELECTED : t.foreground).child(r.name))
                .child(
                  h_flex()
                    .w(10)
                    .flex_none()
                    .justify_center()
                    .when(marks[r.id] === "blocked", (el) => el.text_size(13).font_bold().text_color(GOLD).child("!"))
                    .when(marks[r.id] === "working", (el) => el.child(div().size(6).rounded_full().bg(moodColor(t, "working")))),
                ),
            ),
          ),
      ]),
    );
  }
}
